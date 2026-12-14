import { escHtml } from '../ui/icons.js';

export function buildRankingItems(groups, order = 'best', metric = 'winRate') {
  const valid = (groups || []).filter((g) => {
    if (!g || !g.name) return false;
    if (metric === 'winRate') return g.decided > 0;
    if (metric === 'avgGolden') return g.count > 0;
    if (metric === 'count') return g.count > 0;
    return false;
  });

  const mapped = valid.map((g) => {
    let score = 0;
    let valueText = '';
    if (metric === 'winRate') {
      score = (g.wins / g.decided) * 100;
      valueText = `${score.toFixed(1)}% (${g.wins}/${g.decided})`;
    } else if (metric === 'avgGolden') {
      score = g.golden / g.count;
      valueText = `平均 ${score.toFixed(1)} (${g.count}回)`;
    } else {
      score = g.count;
      valueText = `${g.count}回`;
    }
    return {
      name: g.name,
      count: g.count,
      score,
      valueText
    };
  });

  mapped.sort((a, b) => (order === 'worst' ? a.score - b.score : b.score - a.score));
  return mapped.slice(0, 10);
}

export function renderRankingCardHtml(title, items, minSampleWarnThreshold = 3) {
  if (!items || !items.length) return '';
  const hasLowSample = items.some((it) => it.count < minSampleWarnThreshold);

  return `
    <div class="card" style="margin-bottom:12px;">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;gap:8px;">
        <div style="font-weight:800;font-size:14px;">${escHtml(title)}</div>
        ${hasLowSample ? '<span style="font-size:11px;color:var(--warn);">※件数が少ない項目を含みます</span>' : ''}
      </div>
      <div class="ranking-list">
        ${items.map((it, idx) => `
          <div class="ranking-row">
            <div style="display:flex;align-items:center;gap:8px;min-width:0;">
              <span style="font-weight:800;width:22px;color:var(--text-muted);">${idx + 1}.</span>
              <span style="font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escHtml(it.name)}</span>
            </div>
            <span style="font-weight:700;font-size:12px;color:var(--text-secondary);white-space:nowrap;">${escHtml(it.valueText)}</span>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}
