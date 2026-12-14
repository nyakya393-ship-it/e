import { appState, onStateEvent } from '../core/state.js';
import { filterByPeriod, computeBattleStats } from './statistics.js';
import { createChart, destroyAllCharts, exportAnalysisImage } from './charts.js';
import { buildRankingItems, renderRankingCardHtml } from './ranking.js';
import { renderSalmonAnalysisContent } from './salmon-analysis.js';
import { showBottomSheet, closeBottomSheet } from '../ui/modal.js';
import { icon, escHtml } from '../ui/icons.js';

const BATTLE_SUB_TABS = [
  { id: 'all', label: 'すべて' },
  { id: 'rule', label: 'ルール' },
  { id: 'stage', label: 'ステージ' },
  { id: 'weapon', label: 'ブキ' },
  { id: 'color', label: 'インク色' },
  { id: 'award', label: '表彰' }
];

function getPeriodLabel() {
  const { period, dateFrom, dateTo } = appState.analysisView;
  if (period === '7d') return '直近7日';
  if (period === '30d') return '直近30日';
  if (period === 'custom') return `${dateFrom || '指定なし'} 〜 ${dateTo || '指定なし'}`;
  return '全期間';
}

function openPeriodSheet(onApply) {
  const draft = { ...appState.analysisView };

  const bodyHtml = `
    <div style="display:flex;flex-direction:column;gap:10px;">
      <div class="chip-group">
        <button type="button" class="chip ${draft.period === 'all' ? 'active' : ''}" data-ap="all">全期間</button>
        <button type="button" class="chip ${draft.period === '7d' ? 'active' : ''}" data-ap="7d">直近7日</button>
        <button type="button" class="chip ${draft.period === '30d' ? 'active' : ''}" data-ap="30d">直近30日</button>
        <button type="button" class="chip ${draft.period === 'custom' ? 'active' : ''}" data-ap="custom">カスタム期間</button>
      </div>
      <div id="ap-custom-box" class="${draft.period === 'custom' ? '' : 'hidden'}" style="display:flex;gap:8px;align-items:center;">
        <input type="date" id="ap-from" value="${escHtml(draft.dateFrom)}" class="btn" style="flex:1;">
        <span>〜</span>
        <input type="date" id="ap-to" value="${escHtml(draft.dateTo)}" class="btn" style="flex:1;">
      </div>
    </div>
  `;

  showBottomSheet({
    title: '分析期間の指定',
    bodyHtml,
    footerHtml: `<button type="button" class="btn btn-primary" id="ap-apply">適用</button>`,
    onMount: (sheet) => {
      const customBox = sheet.querySelector('#ap-custom-box');
      sheet.querySelectorAll('[data-ap]').forEach((btn) => {
        btn.onclick = () => {
          draft.period = btn.dataset.ap;
          sheet.querySelectorAll('[data-ap]').forEach((b) => b.classList.toggle('active', b === btn));
          customBox.classList.toggle('hidden', draft.period !== 'custom');
        };
      });

      sheet.querySelector('#ap-apply').onclick = () => {
        appState.analysisView.period = draft.period;
        appState.analysisView.dateFrom = sheet.querySelector('#ap-from')?.value || '';
        appState.analysisView.dateTo = sheet.querySelector('#ap-to')?.value || '';
        closeBottomSheet();
        if (onApply) onApply();
      };
    }
  });
}

function renderBattleAnalysisContent(rootEl) {
  const { period, dateFrom, dateTo, battleSubTab, rankingOrder } = appState.analysisView;
  const battles = filterByPeriod(appState.battles, period, dateFrom, dateTo);
  const stats = computeBattleStats(battles);

  if (!stats) {
    rootEl.innerHTML = `<div class="empty-state card">対象期間のバトルデータがありません</div>`;
    return { kpis: [], chartCanvases: [], rankings: [] };
  }

  const kpis = [{ label: 'バトル数', value: `${stats.total} 戦` }];
  if (stats.winRate !== null) kpis.push({ label: '勝率', value: `${stats.winRate.toFixed(1)}%` });
  if (stats.avgKill !== null) kpis.push({ label: '平均キル', value: stats.avgKill.toFixed(2) });
  if (stats.avgDeath !== null) kpis.push({ label: '平均デス', value: stats.avgDeath.toFixed(2) });
  if (stats.avgSpecial !== null) kpis.push({ label: '平均スペシャル', value: stats.avgSpecial.toFixed(2) });
  if (stats.avgPaint !== null) kpis.push({ label: '平均塗り', value: `${Math.round(stats.avgPaint)}p` });
  if (stats.kd !== null) kpis.push({ label: 'K/D', value: stats.kd.toFixed(2) });
  if (stats.spd !== null) kpis.push({ label: 'SP/D', value: stats.spd.toFixed(2) });
  if (stats.paintPerD !== null) kpis.push({ label: '塗り/D', value: Math.round(stats.paintPerD) });

  const showRule = battleSubTab === 'all' || battleSubTab === 'rule';
  const showStage = battleSubTab === 'all' || battleSubTab === 'stage';
  const showWeapon = battleSubTab === 'all' || battleSubTab === 'weapon';
  const showColor = battleSubTab === 'all' || battleSubTab === 'color';
  const showAward = battleSubTab === 'all' || battleSubTab === 'award';

  const ruleRank = buildRankingItems(stats.byRule, rankingOrder, 'winRate');
  const stageRank = buildRankingItems(stats.byStage, rankingOrder, 'winRate');
  const weaponRank = buildRankingItems(stats.byWeapon, rankingOrder, 'winRate');
  const awardRank = buildRankingItems(stats.byAward, rankingOrder, 'count');

  rootEl.innerHTML = `
    <div class="kpi-grid">
      ${kpis.map((k) => `<div class="kpi-card"><div class="kpi-label">${k.label}</div><div class="kpi-value">${escHtml(k.value)}</div></div>`).join('')}
    </div>

    <div class="chip-group" style="margin-bottom:12px;">
      ${BATTLE_SUB_TABS.map((t) => `<button type="button" class="chip ${battleSubTab === t.id ? 'active' : ''}" data-ba-sub="${t.id}">${t.label}</button>`).join('')}
    </div>

    ${showRule ? `<div class="card chart-card"><div style="font-weight:800;font-size:14px;margin-bottom:8px;">ルール別勝率</div><div class="chart-wrap"><canvas id="ba-chart-rule"></canvas></div></div>` : ''}
    ${showStage ? `<div class="card chart-card"><div style="font-weight:800;font-size:14px;margin-bottom:8px;">ステージ別勝率</div><div class="chart-wrap"><canvas id="ba-chart-stage"></canvas></div></div>` : ''}
    ${showWeapon ? `<div class="card chart-card"><div style="font-weight:800;font-size:14px;margin-bottom:8px;">よく使うブキ別勝率</div><div class="chart-wrap"><canvas id="ba-chart-weapon"></canvas></div></div>` : ''}
    ${showColor ? `<div class="card chart-card"><div style="font-weight:800;font-size:14px;margin-bottom:8px;">インク色別勝率</div><div class="chart-wrap"><canvas id="ba-chart-color"></canvas></div></div>` : ''}
    ${showAward ? `<div class="card chart-card"><div style="font-weight:800;font-size:14px;margin-bottom:8px;">表彰獲得回数</div><div class="chart-wrap"><canvas id="ba-chart-award"></canvas></div></div>` : ''}

    <div style="display:flex;align-items:center;justify-content:space-between;margin:12px 0 8px;">
      <div style="font-weight:800;font-size:15px;">ランキング (上位10件)</div>
      <button type="button" class="btn btn-sm" id="ba-rank-order">${rankingOrder === 'best' ? '良い順' : '悪い順'}</button>
    </div>

    ${showRule ? renderRankingCardHtml('ルール別勝率', ruleRank) : ''}
    ${showStage ? renderRankingCardHtml('ステージ別勝率', stageRank) : ''}
    ${showWeapon ? renderRankingCardHtml('ブキ別勝率', weaponRank) : ''}
    ${showAward ? renderRankingCardHtml('表彰獲得数', awardRank) : ''}
  `;

  const chartCanvases = [];

  if (showRule) {
    const c = rootEl.querySelector('#ba-chart-rule');
    const items = stats.byRule.filter((g) => g.decided > 0);
    createChart(c, {
      type: 'bar',
      data: {
        labels: items.map((g) => g.name),
        datasets: [{ data: items.map((g) => Number(((g.wins / g.decided) * 100).toFixed(1))), backgroundColor: '#603aff' }]
      },
      options: { scales: { y: { max: 100 } } }
    });
    chartCanvases.push({ title: 'ルール別勝率 (%)', canvas: c });
  }

  if (showStage) {
    const c = rootEl.querySelector('#ba-chart-stage');
    const items = stats.byStage.filter((g) => g.decided > 0).slice(0, 12);
    createChart(c, {
      type: 'bar',
      data: {
        labels: items.map((g) => g.name),
        datasets: [{ data: items.map((g) => Number(((g.wins / g.decided) * 100).toFixed(1))), backgroundColor: '#22c55e' }]
      },
      options: { scales: { y: { max: 100 } } }
    });
    chartCanvases.push({ title: 'ステージ別勝率 (%)', canvas: c });
  }

  if (showWeapon) {
    const c = rootEl.querySelector('#ba-chart-weapon');
    const items = [...stats.byWeapon].filter((g) => g.decided > 0).sort((a, b) => b.count - a.count).slice(0, 10);
    createChart(c, {
      type: 'bar',
      data: {
        labels: items.map((g) => g.name),
        datasets: [{ data: items.map((g) => Number(((g.wins / g.decided) * 100).toFixed(1))), backgroundColor: '#38bdf8' }]
      },
      options: { scales: { y: { max: 100 } } }
    });
    chartCanvases.push({ title: 'ブキ別勝率 (%)', canvas: c });
  }

  if (showColor) {
    const c = rootEl.querySelector('#ba-chart-color');
    const items = [...stats.byColor].filter((g) => g.decided > 0).sort((a, b) => b.count - a.count).slice(0, 10);
    createChart(c, {
      type: 'bar',
      data: {
        labels: items.map((g) => g.name),
        datasets: [{
          data: items.map((g) => Number(((g.wins / g.decided) * 100).toFixed(1))),
          backgroundColor: items.map((g) => g.name)
        }]
      },
      options: { scales: { y: { max: 100 } } }
    });
    chartCanvases.push({ title: 'インク色別勝率 (%)', canvas: c });
  }

  if (showAward) {
    const c = rootEl.querySelector('#ba-chart-award');
    const items = [...stats.byAward].sort((a, b) => b.count - a.count).slice(0, 10);
    createChart(c, {
      type: 'bar',
      data: {
        labels: items.map((g) => g.name),
        datasets: [{ data: items.map((g) => g.count), backgroundColor: '#facc15' }]
      }
    });
    chartCanvases.push({ title: '表彰獲得回数', canvas: c });
  }

  const rankings = [];
  if (showRule && ruleRank.length) rankings.push({ title: 'ルール別勝率', items: ruleRank });
  if (showStage && stageRank.length) rankings.push({ title: 'ステージ別勝率', items: stageRank });
  if (showWeapon && weaponRank.length) rankings.push({ title: 'ブキ別勝率', items: weaponRank });
  if (showAward && awardRank.length) rankings.push({ title: '表彰獲得数', items: awardRank });

  return { kpis, chartCanvases, rankings };
}

export function initAnalysisTab() {
  onStateEvent('recordsUpdated', () => {
    if (appState.activeTab === 'analysis') renderAnalysisTab();
  });
  onStateEvent('importCompleted', () => {
    renderAnalysisTab();
  });
  onStateEvent('tabChanged', (tab) => {
    if (tab === 'analysis') renderAnalysisTab();
  });
  renderAnalysisTab();
}

export function renderAnalysisTab() {
  const container = document.getElementById('view-tab-analysis');
  if (!container) return;

  destroyAllCharts();
  const { mode } = appState.analysisView;

  container.innerHTML = `
    <div class="list-toolbar">
      <div class="toolbar-actions">
        <div class="chip-group">
          <button type="button" class="chip ${mode === 'battle' ? 'active' : ''}" id="an-mode-battle">バトル分析</button>
          <button type="button" class="chip ${mode === 'salmon' ? 'active' : ''}" id="an-mode-salmon">サーモンラン分析</button>
        </div>
        <div style="display:flex;gap:6px;">
          <button type="button" class="btn btn-sm" id="an-period-btn">
            ${icon('calendar', 15)}
            <span>${escHtml(getPeriodLabel())}</span>
          </button>
          <button type="button" class="btn btn-sm btn-primary" id="an-export-btn">
            ${icon('share', 15)}
            <span>画像出力</span>
          </button>
        </div>
      </div>
    </div>
    <div id="analysis-content"></div>
  `;

  const contentEl = container.querySelector('#analysis-content');
  const exportPayload = mode === 'battle'
    ? renderBattleAnalysisContent(contentEl)
    : renderSalmonAnalysisContent(contentEl);

  container.querySelector('#an-mode-battle').onclick = () => {
    appState.analysisView.mode = 'battle';
    renderAnalysisTab();
  };
  container.querySelector('#an-mode-salmon').onclick = () => {
    appState.analysisView.mode = 'salmon';
    renderAnalysisTab();
  };
  container.querySelector('#an-period-btn').onclick = () => {
    openPeriodSheet(() => renderAnalysisTab());
  };
  container.querySelector('#an-export-btn').onclick = () => {
    exportAnalysisImage({
      title: mode === 'battle' ? 'バトル分析' : 'サーモンラン分析',
      periodLabel: getPeriodLabel(),
      ...exportPayload
    });
  };

  // Sub-tab & ranking order listeners
  contentEl.querySelectorAll('[data-ba-sub]').forEach((btn) => {
    btn.onclick = () => {
      appState.analysisView.battleSubTab = btn.dataset.baSub;
      renderAnalysisTab();
    };
  });
  contentEl.querySelectorAll('[data-sa-sub]').forEach((btn) => {
    btn.onclick = () => {
      appState.analysisView.salmonSubTab = btn.dataset.saSub;
      renderAnalysisTab();
    };
  });
  const baOrder = contentEl.querySelector('#ba-rank-order');
  if (baOrder) {
    baOrder.onclick = () => {
      appState.analysisView.rankingOrder = appState.analysisView.rankingOrder === 'best' ? 'worst' : 'best';
      renderAnalysisTab();
    };
  }
  const saOrder = contentEl.querySelector('#sa-rank-order');
  if (saOrder) {
    saOrder.onclick = () => {
      appState.analysisView.rankingOrder = appState.analysisView.rankingOrder === 'best' ? 'worst' : 'best';
      renderAnalysisTab();
    };
  }
}
