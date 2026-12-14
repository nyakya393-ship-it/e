import { showToast } from '../ui/toast.js';
import { triggerBlobDownload } from '../database/backup.js';

const activeCharts = [];

export function destroyAllCharts() {
  while (activeCharts.length > 0) {
    const ch = activeCharts.pop();
    try { ch.destroy(); } catch {}
  }
}

export function createChart(canvas, config) {
  if (!canvas || typeof window.Chart === 'undefined') return null;
  const chart = new window.Chart(canvas, config);
  activeCharts.push(chart);
  return chart;
}

/**
 * Exports full analysis report (KPIs, charts, rankings, even offscreen) as a PNG image.
 * Mobile: portrait layout; Tablet/PC: wider 2-column grid layout.
 */
export async function exportAnalysisImage({ title, periodLabel, kpis, chartCanvases, rankings }) {
  const isMobile = window.innerWidth < 768;
  const width = isMobile ? 760 : 1200;
  const pad = 32;
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';

  const bg = isDark ? '#111420' : '#f3f5fa';
  const cardBg = isDark ? '#1e2336' : '#ffffff';
  const border = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.12)';
  const text = isDark ? '#f1f5f9' : '#151926';
  const muted = isDark ? '#9aa4bc' : '#525d73';

  // Calculate total height dynamically
  const kpiCols = isMobile ? 2 : 4;
  const kpiRows = Math.ceil(kpis.length / kpiCols);
  const kpiBlockH = kpiRows * 76 + Math.max(0, kpiRows - 1) * 12;

  const validCharts = chartCanvases.filter((c) => c.canvas && c.canvas.width > 0);
  const chartCols = isMobile ? 1 : 2;
  const chartH = 240;
  const chartRows = Math.ceil(validCharts.length / chartCols);
  const chartBlockH = chartRows * (chartH + 46);

  const rankItemH = 34;
  const rankBlockH = rankings.reduce((acc, rk) => acc + 42 + rk.items.length * rankItemH + 16, 0);

  const totalHeight = pad * 2 + 74 + kpiBlockH + 24 + chartBlockH + 20 + rankBlockH + 24;

  const out = document.createElement('canvas');
  out.width = width;
  out.height = Math.max(480, totalHeight);
  const ctx = out.getContext('2d');

  // Background
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, out.width, out.height);

  // Header
  let y = pad;
  ctx.fillStyle = text;
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText(`Horagai Bay Viewer · ${title}`, pad, y + 24);
  ctx.fillStyle = muted;
  ctx.font = '14px sans-serif';
  ctx.fillText(`期間: ${periodLabel} · 出力日時: ${new Date().toLocaleString('ja-JP')}`, pad, y + 50);
  y += 74;

  // KPIs
  const kpiW = (width - pad * 2 - (kpiCols - 1) * 12) / kpiCols;
  kpis.forEach((k, i) => {
    const col = i % kpiCols;
    const row = Math.floor(i / kpiCols);
    const x = pad + col * (kpiW + 12);
    const ky = y + row * 88;
    ctx.fillStyle = cardBg;
    ctx.strokeStyle = border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, ky, kpiW, 76, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = muted;
    ctx.font = '12px sans-serif';
    ctx.fillText(k.label, x + 14, ky + 24);
    ctx.fillStyle = text;
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(String(k.value), x + 14, ky + 54);
  });
  y += kpiBlockH + 24;

  // Charts
  const cW = (width - pad * 2 - (chartCols - 1) * 16) / chartCols;
  validCharts.forEach((item, i) => {
    const col = i % chartCols;
    const row = Math.floor(i / chartCols);
    const x = pad + col * (cW + 16);
    const cy = y + row * (chartH + 46);

    ctx.fillStyle = cardBg;
    ctx.strokeStyle = border;
    ctx.beginPath();
    ctx.roundRect(x, cy, cW, chartH + 34, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = text;
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText(item.title, x + 14, cy + 22);
    ctx.drawImage(item.canvas, x + 10, cy + 32, cW - 20, chartH - 8);
  });
  y += chartBlockH + 20;

  // Rankings
  rankings.forEach((rk) => {
    ctx.fillStyle = text;
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText(rk.title, pad, y + 20);
    y += 32;

    rk.items.forEach((it, idx) => {
      ctx.fillStyle = cardBg;
      ctx.strokeStyle = border;
      ctx.beginPath();
      ctx.roundRect(pad, y, width - pad * 2, 28, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = text;
      ctx.font = '13px sans-serif';
      ctx.fillText(`${idx + 1}. ${it.name}`, pad + 12, y + 19);
      ctx.textAlign = 'right';
      ctx.fillText(it.valueText, width - pad - 12, y + 19);
      ctx.textAlign = 'left';
      y += rankItemH;
    });
    y += 16;
  });

  const blob = await new Promise((resolve) => out.toBlob(resolve, 'image/png'));
  if (!blob) {
    showToast('画像の生成に失敗しました');
    return;
  }

  const filename = `horagai-analysis-${new Date().toISOString().slice(0, 10)}.png`;
  const file = new File([blob], filename, { type: 'image/png' });

  if (navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
    try {
      await navigator.share({
        title: `Horagai Bay Viewer - ${title}`,
        files: [file]
      });
      return;
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      // Fallback to download
    }
  }

  triggerBlobDownload(blob, filename);
  showToast('分析画像を保存しました');
}
