import { appState } from '../core/state.js';
import { filterByPeriod, computeSalmonStats } from './statistics.js';
import { createChart } from './charts.js';
import { buildRankingItems, renderRankingCardHtml } from './ranking.js';
import { escHtml } from '../ui/icons.js';

const SUB_TABS = [
  { id: 'all', label: 'すべて' },
  { id: 'danger', label: '危険度' },
  { id: 'stage', label: 'ステージ' },
  { id: 'okashira', label: 'オカシラシャケ' },
  { id: 'boss', label: 'ボスシャケ' }
];

export function renderSalmonAnalysisContent(rootEl) {
  const { period, dateFrom, dateTo, salmonSubTab, rankingOrder } = appState.analysisView;
  const runs = filterByPeriod(appState.salmonRuns, period, dateFrom, dateTo);
  const stats = computeSalmonStats(runs);

  if (!stats) {
    rootEl.innerHTML = `<div class="empty-state card">対象期間のサーモンランデータがありません</div>`;
    return { kpis: [], chartCanvases: [], rankings: [] };
  }

  const kpis = [
    { label: 'バイト数', value: `${stats.total} 回` },
    { label: '成功率', value: `${stats.clearRate.toFixed(1)}%` },
    { label: '平均金イクラ', value: stats.avgGolden.toFixed(1) },
    { label: '平均赤イクラ', value: stats.avgRed.toFixed(1) }
  ];
  if (stats.avgRescue !== null) kpis.push({ label: '平均救助', value: stats.avgRescue.toFixed(1) });
  if (stats.avgDeath !== null) kpis.push({ label: '平均デス', value: stats.avgDeath.toFixed(1) });

  const showStage = salmonSubTab === 'all' || salmonSubTab === 'stage';
  const showDanger = salmonSubTab === 'all' || salmonSubTab === 'danger';
  const showOkashira = salmonSubTab === 'all' || salmonSubTab === 'okashira';
  const showBoss = salmonSubTab === 'all' || salmonSubTab === 'boss';

  const stageRank = buildRankingItems(stats.byStage, rankingOrder, 'winRate');
  const dangerRank = buildRankingItems(stats.byDanger, rankingOrder, 'winRate');
  const bossRank = buildRankingItems(
    stats.byBoss.map((b) => ({ name: b.name, count: b.totalDefeat })),
    rankingOrder,
    'count'
  );

  rootEl.innerHTML = `
    <div class="kpi-grid">
      ${kpis.map((k) => `<div class="kpi-card"><div class="kpi-label">${k.label}</div><div class="kpi-value">${escHtml(k.value)}</div></div>`).join('')}
    </div>

    <div class="chip-group" style="margin-bottom:12px;">
      ${SUB_TABS.map((t) => `<button type="button" class="chip ${salmonSubTab === t.id ? 'active' : ''}" data-sa-sub="${t.id}">${t.label}</button>`).join('')}
    </div>

    ${showStage ? `<div class="card chart-card"><div style="font-weight:800;font-size:14px;margin-bottom:8px;">ステージ別成功率</div><div class="chart-wrap"><canvas id="sa-chart-stage"></canvas></div></div>` : ''}
    ${showDanger ? `<div class="card chart-card"><div style="font-weight:800;font-size:14px;margin-bottom:8px;">危険度帯別成功率</div><div class="chart-wrap"><canvas id="sa-chart-danger"></canvas></div></div>` : ''}
    ${showOkashira ? `<div class="card chart-card"><div style="font-weight:800;font-size:14px;margin-bottom:8px;">オカシラシャケ成否</div><div class="chart-wrap"><canvas id="sa-chart-okashira"></canvas></div></div>` : ''}
    ${showBoss ? `<div class="card chart-card"><div style="font-weight:800;font-size:14px;margin-bottom:8px;">ボスシャケ討伐数</div><div class="chart-wrap"><canvas id="sa-chart-boss"></canvas></div></div>` : ''}

    <div style="display:flex;align-items:center;justify-content:space-between;margin:12px 0 8px;">
      <div style="font-weight:800;font-size:15px;">ランキング (上位10件)</div>
      <button type="button" class="btn btn-sm" id="sa-rank-order">${rankingOrder === 'best' ? '良い順' : '悪い順'}</button>
    </div>

    ${showStage ? renderRankingCardHtml('ステージ別成功率', stageRank) : ''}
    ${showDanger ? renderRankingCardHtml('危険度帯別成功率', dangerRank) : ''}
    ${showBoss ? renderRankingCardHtml('ボスシャケ討伐数', bossRank) : ''}
  `;

  const chartCanvases = [];

  if (showStage) {
    const c = rootEl.querySelector('#sa-chart-stage');
    createChart(c, {
      type: 'bar',
      data: {
        labels: stats.byStage.map((g) => g.name),
        datasets: [{ data: stats.byStage.map((g) => Number(((g.wins / g.decided) * 100).toFixed(1))), backgroundColor: '#ff6b2c' }]
      },
      options: { scales: { y: { max: 100 } } }
    });
    chartCanvases.push({ title: 'ステージ別成功率 (%)', canvas: c });
  }

  if (showDanger) {
    const c = rootEl.querySelector('#sa-chart-danger');
    createChart(c, {
      type: 'bar',
      data: {
        labels: stats.byDanger.map((g) => g.name),
        datasets: [{ data: stats.byDanger.map((g) => Number(((g.wins / g.decided) * 100).toFixed(1))), backgroundColor: '#facc15' }]
      },
      options: { scales: { y: { max: 100 } } }
    });
    chartCanvases.push({ title: '危険度帯別成功率 (%)', canvas: c });
  }

  if (showOkashira) {
    const c = rootEl.querySelector('#sa-chart-okashira');
    createChart(c, {
      type: 'bar',
      data: {
        labels: stats.byOkashira.map((g) => g.name),
        datasets: [{ data: stats.byOkashira.map((g) => Number(((g.wins / g.decided) * 100).toFixed(1))), backgroundColor: '#22c55e' }]
      },
      options: { scales: { y: { max: 100 } } }
    });
    chartCanvases.push({ title: 'オカシラシャケ成功率 (%)', canvas: c });
  }

  if (showBoss) {
    const c = rootEl.querySelector('#sa-chart-boss');
    const topBoss = [...stats.byBoss].sort((a, b) => b.totalDefeat - a.totalDefeat).slice(0, 10);
    createChart(c, {
      type: 'bar',
      data: {
        labels: topBoss.map((g) => g.name),
        datasets: [{ data: topBoss.map((g) => g.totalDefeat), backgroundColor: '#38bdf8' }]
      }
    });
    chartCanvases.push({ title: 'ボスシャケ討伐数', canvas: c });
  }

  const rankings = [];
  if (showStage && stageRank.length) rankings.push({ title: 'ステージ別成功率', items: stageRank });
  if (showDanger && dangerRank.length) rankings.push({ title: '危険度帯別成功率', items: dangerRank });
  if (showBoss && bossRank.length) rankings.push({ title: 'ボスシャケ討伐数', items: bossRank });

  return { kpis, chartCanvases, rankings };
}
