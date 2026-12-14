import { appState } from '../core/state.js';
import { normalizeSearchText } from '../ui/toast.js';
import { showBottomSheet, closeBottomSheet } from '../ui/modal.js';
import { icon, escHtml } from '../ui/icons.js';

export function getFilteredAndSortedBattles() {
  const { keyword, sortOrder, filters } = appState.battleView;
  const keywords = normalizeSearchText(keyword).split(/\s+/).filter(Boolean);

  const filtered = appState.battles.filter((b) => {
    // Keyword AND match
    if (keywords.length > 0) {
      for (const kw of keywords) {
        if (!b.searchText.includes(kw)) return false;
      }
    }

    // Category filters (OR within category, AND across categories)
    if (filters.modes.length > 0 && !filters.modes.includes(b.modeLabel)) return false;
    if (filters.rules.length > 0 && !filters.rules.includes(b.ruleName)) return false;
    if (filters.stages.length > 0 && !filters.stages.includes(b.stageName)) return false;
    if (filters.weapons.length > 0) {
      const hasWeapon = filters.weapons.some((w) => b.weapons.includes(w));
      if (!hasWeapon) return false;
    }
    if (filters.results.length > 0 && !filters.results.includes(b.judgement)) return false;

    if (filters.dateFrom || filters.dateTo) {
      if (!b.playedTime) return false;
      const dStr = b.playedTime.slice(0, 10);
      if (filters.dateFrom && dStr < filters.dateFrom) return false;
      if (filters.dateTo && dStr > filters.dateTo) return false;
    }

    return true;
  });

  // Sort: unknown playedTime ALWAYS at the end
  filtered.sort((a, b) => {
    const ta = a.playedTime ? new Date(a.playedTime).getTime() : NaN;
    const tb = b.playedTime ? new Date(b.playedTime).getTime() : NaN;
    const va = !Number.isNaN(ta);
    const vb = !Number.isNaN(tb);

    if (va && !vb) return -1;
    if (!va && vb) return 1;
    if (!va && !vb) return 0;

    return sortOrder === 'asc' ? ta - tb : tb - ta;
  });

  return filtered;
}

export function getActiveBattleFilterCount() {
  const f = appState.battleView.filters;
  let count = 0;
  count += f.modes.length + f.rules.length + f.stages.length + f.weapons.length + f.results.length;
  if (f.dateFrom || f.dateTo) count += 1;
  return count;
}

export function openBattleFilterSheet(onApply) {
  const battles = appState.battles;
  const draft = JSON.parse(JSON.stringify(appState.battleView.filters));

  const unique = (arr) => Array.from(new Set(arr.filter(Boolean))).sort((a, b) => a.localeCompare(b, 'ja'));
  const modes = unique(battles.map((b) => b.modeLabel));
  const rules = unique(battles.map((b) => b.ruleName));
  const stages = unique(battles.map((b) => b.stageName));
  const weapons = unique(battles.flatMap((b) => b.weapons));
  const results = unique(battles.map((b) => b.judgement));

  // Initial state: ALL collapsed (Spec 4-3)
  const sections = [
    { key: 'modes', label: 'モード', items: modes },
    { key: 'rules', label: 'ルール', items: rules },
    { key: 'stages', label: 'ステージ', items: stages },
    { key: 'weapons', label: 'ブキ', items: weapons },
    { key: 'results', label: '結果', items: results }
  ];

  const bodyHtml = `
    <div>
      ${sections.map((sec) => `
        <div class="accordion-item" data-acc="${sec.key}">
          <button type="button" class="accordion-trigger" data-acc-btn="${sec.key}">
            <span>${sec.label} ${draft[sec.key].length ? `(${draft[sec.key].length})` : ''}</span>
            ${icon('chevronDown', 18)}
          </button>
          <div class="accordion-content hidden" data-acc-body="${sec.key}">
            ${sec.items.length ? sec.items.map((item) => `
              <button type="button" class="chip ${draft[sec.key].includes(item) ? 'active' : ''}" data-filter-key="${sec.key}" data-filter-val="${escHtml(item)}">
                ${escHtml(item)}
              </button>
            `).join('') : '<span style="font-size:12px;color:var(--text-muted);">選択肢がありません</span>'}
          </div>
        </div>
      `).join('')}
      <div class="accordion-item" data-acc="date">
        <button type="button" class="accordion-trigger" data-acc-btn="date">
          <span>日付 ${(draft.dateFrom || draft.dateTo) ? '(指定あり)' : ''}</span>
          ${icon('chevronDown', 18)}
        </button>
        <div class="accordion-content hidden" data-acc-body="date" style="flex-direction:column;align-items:stretch;">
          <div style="display:flex;gap:8px;align-items:center;">
            <input type="date" id="bf-date-from" value="${escHtml(draft.dateFrom)}" class="btn" style="flex:1;">
            <span>〜</span>
            <input type="date" id="bf-date-to" value="${escHtml(draft.dateTo)}" class="btn" style="flex:1;">
          </div>
        </div>
      </div>
    </div>
  `;

  showBottomSheet({
    title: 'バトル絞り込み',
    bodyHtml,
    footerHtml: `
      <button type="button" class="btn" id="bf-reset">リセット</button>
      <button type="button" class="btn btn-primary" id="bf-apply">適用</button>
    `,
    onMount: (sheet) => {
      sheet.querySelectorAll('[data-acc-btn]').forEach((btn) => {
        btn.onclick = () => {
          const key = btn.dataset.accBtn;
          const body = sheet.querySelector(`[data-acc-body="${key}"]`);
          if (body) body.classList.toggle('hidden');
        };
      });

      sheet.querySelectorAll('[data-filter-key]').forEach((chip) => {
        chip.onclick = () => {
          const key = chip.dataset.filterKey;
          const val = chip.dataset.filterVal;
          const idx = draft[key].indexOf(val);
          if (idx === -1) draft[key].push(val);
          else draft[key].splice(idx, 1);
          chip.classList.toggle('active', idx === -1);
        };
      });

      sheet.querySelector('#bf-reset').onclick = () => {
        appState.battleView.filters = {
          modes: [], rules: [], stages: [], weapons: [], results: [], dateFrom: '', dateTo: ''
        };
        closeBottomSheet();
        if (onApply) onApply();
      };

      sheet.querySelector('#bf-apply').onclick = () => {
        draft.dateFrom = sheet.querySelector('#bf-date-from')?.value || '';
        draft.dateTo = sheet.querySelector('#bf-date-to')?.value || '';
        appState.battleView.filters = draft;
        closeBottomSheet();
        if (onApply) onApply();
      };
    }
  });
}
