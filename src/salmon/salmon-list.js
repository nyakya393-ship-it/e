import { appState, onStateEvent } from '../core/state.js';
import { pushSubscreen } from '../core/router.js';
import { icon, escHtml } from '../ui/icons.js';
import { formatDateTime, normalizeSearchText, highlightText } from '../ui/toast.js';
import { showBottomSheet, closeBottomSheet } from '../ui/modal.js';
import { openZipPicker } from '../import/import-manager.js';
import { renderSalmonDetailSubscreen } from './salmon-detail.js';

let searchTimer = null;
let displayLimit = 80;

export function initSalmonList() {
  onStateEvent('recordsUpdated', () => {
    displayLimit = 80;
    renderSalmonTab();
  });
  onStateEvent('tabChanged', (tab) => {
    if (tab === 'salmon') renderSalmonTab();
  });
  renderSalmonTab();
}

function getFilteredAndSortedSalmon() {
  const { keyword, sortOrder, filters } = appState.salmonView;
  const keywords = normalizeSearchText(keyword).split(/\s+/).filter(Boolean);

  const filtered = appState.salmonRuns.filter((s) => {
    if (keywords.length > 0) {
      for (const kw of keywords) {
        if (!s.searchText.includes(kw)) return false;
      }
    }

    if (filters.kinds.length > 0 && !filters.kinds.includes(s.kindLabel)) return false;
    if (filters.stages.length > 0 && !filters.stages.includes(s.stageName)) return false;
    if (filters.results.length > 0 && !filters.results.includes(s.resultLabel)) return false;
    if (filters.grades.length > 0 && !filters.grades.includes(s.gradeName)) return false;
    if (filters.bosses.length > 0 && !filters.bosses.includes(s.okashiraName)) return false;

    if (filters.dangerMin !== '' && (s.dangerPercent === null || s.dangerPercent < Number(filters.dangerMin))) return false;
    if (filters.dangerMax !== '' && (s.dangerPercent === null || s.dangerPercent > Number(filters.dangerMax))) return false;

    if (filters.dateFrom || filters.dateTo) {
      if (!s.playedTime) return false;
      const dStr = s.playedTime.slice(0, 10);
      if (filters.dateFrom && dStr < filters.dateFrom) return false;
      if (filters.dateTo && dStr > filters.dateTo) return false;
    }

    return true;
  });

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

function getActiveSalmonFilterCount() {
  const f = appState.salmonView.filters;
  let c = f.kinds.length + f.stages.length + f.results.length + f.grades.length + f.bosses.length;
  if (f.dangerMin !== '' || f.dangerMax !== '') c += 1;
  if (f.dateFrom || f.dateTo) c += 1;
  return c;
}

function openSalmonFilterSheet(onApply) {
  const runs = appState.salmonRuns;
  const draft = JSON.parse(JSON.stringify(appState.salmonView.filters));
  const unique = (arr) => Array.from(new Set(arr.filter(Boolean))).sort((a, b) => a.localeCompare(b, 'ja'));

  const sections = [
    { key: 'kinds', label: 'バイト種類', items: unique(runs.map((r) => r.kindLabel)) },
    { key: 'stages', label: 'ステージ', items: unique(runs.map((r) => r.stageName)) },
    { key: 'results', label: '結果', items: unique(runs.map((r) => r.resultLabel)) },
    { key: 'grades', label: '評価', items: unique(runs.map((r) => r.gradeName)) },
    { key: 'bosses', label: 'オカシラシャケ', items: unique(runs.map((r) => r.okashiraName)) }
  ];

  const bodyHtml = `
    <div>
      ${sections.map((sec) => `
        <div class="accordion-item">
          <button type="button" class="accordion-trigger" data-sacc-btn="${sec.key}">
            <span>${sec.label} ${draft[sec.key].length ? `(${draft[sec.key].length})` : ''}</span>
            ${icon('chevronDown', 18)}
          </button>
          <div class="accordion-content hidden" data-sacc-body="${sec.key}">
            ${sec.items.length ? sec.items.map((item) => `
              <button type="button" class="chip ${draft[sec.key].includes(item) ? 'active' : ''}" data-sf-key="${sec.key}" data-sf-val="${escHtml(item)}">
                ${escHtml(item)}
              </button>
            `).join('') : '<span style="font-size:12px;color:var(--text-muted);">選択肢がありません</span>'}
          </div>
        </div>
      `).join('')}

      <div class="accordion-item">
        <button type="button" class="accordion-trigger" data-sacc-btn="danger">
          <span>危険度 ${(draft.dangerMin !== '' || draft.dangerMax !== '') ? '(指定あり)' : ''}</span>
          ${icon('chevronDown', 18)}
        </button>
        <div class="accordion-content hidden" data-sacc-body="danger" style="align-items:center;">
          <input type="number" id="sf-danger-min" placeholder="最小%" value="${escHtml(draft.dangerMin)}" class="btn" style="width:90px;">
          <span>〜</span>
          <input type="number" id="sf-danger-max" placeholder="最大%" value="${escHtml(draft.dangerMax)}" class="btn" style="width:90px;">
        </div>
      </div>

      <div class="accordion-item">
        <button type="button" class="accordion-trigger" data-sacc-btn="date">
          <span>日付 ${(draft.dateFrom || draft.dateTo) ? '(指定あり)' : ''}</span>
          ${icon('chevronDown', 18)}
        </button>
        <div class="accordion-content hidden" data-sacc-body="date" style="flex-direction:column;align-items:stretch;">
          <div style="display:flex;gap:8px;align-items:center;">
            <input type="date" id="sf-date-from" value="${escHtml(draft.dateFrom)}" class="btn" style="flex:1;">
            <span>〜</span>
            <input type="date" id="sf-date-to" value="${escHtml(draft.dateTo)}" class="btn" style="flex:1;">
          </div>
        </div>
      </div>
    </div>
  `;

  showBottomSheet({
    title: 'サーモンラン絞り込み',
    bodyHtml,
    footerHtml: `
      <button type="button" class="btn" id="sf-reset">リセット</button>
      <button type="button" class="btn btn-primary" id="sf-apply">適用</button>
    `,
    onMount: (sheet) => {
      sheet.querySelectorAll('[data-sacc-btn]').forEach((btn) => {
        btn.onclick = () => {
          const body = sheet.querySelector(`[data-sacc-body="${btn.dataset.saccBtn}"]`);
          if (body) body.classList.toggle('hidden');
        };
      });

      sheet.querySelectorAll('[data-sf-key]').forEach((chip) => {
        chip.onclick = () => {
          const key = chip.dataset.sfKey;
          const val = chip.dataset.sfVal;
          const idx = draft[key].indexOf(val);
          if (idx === -1) draft[key].push(val);
          else draft[key].splice(idx, 1);
          chip.classList.toggle('active', idx === -1);
        };
      });

      sheet.querySelector('#sf-reset').onclick = () => {
        appState.salmonView.filters = {
          kinds: [], stages: [], results: [], dangerMin: '', dangerMax: '', grades: [], bosses: [], dateFrom: '', dateTo: ''
        };
        closeBottomSheet();
        if (onApply) onApply();
      };

      sheet.querySelector('#sf-apply').onclick = () => {
        draft.dangerMin = sheet.querySelector('#sf-danger-min')?.value || '';
        draft.dangerMax = sheet.querySelector('#sf-danger-max')?.value || '';
        draft.dateFrom = sheet.querySelector('#sf-date-from')?.value || '';
        draft.dateTo = sheet.querySelector('#sf-date-to')?.value || '';
        appState.salmonView.filters = draft;
        closeBottomSheet();
        if (onApply) onApply();
      };
    }
  });
}

export function renderSalmonTab() {
  const container = document.getElementById('view-tab-salmon');
  if (!container) return;

  const { keyword, sortOrder } = appState.salmonView;
  const filterCount = getActiveSalmonFilterCount();

  if (appState.salmonRuns.length === 0) {
    container.innerHTML = `
      <div class="empty-state card">
        ${icon('fish', 42)}
        <div style="font-size:16px;font-weight:800;">サーモンラン記録がまだありません</div>
        <div style="font-size:13px;max-width:340px;">
          ホラガイベイからエクスポートしたZIPファイルを取り込むと、サーモンランの記録を閲覧・分析できます。
        </div>
        <button type="button" class="btn btn-primary" id="salmon-empty-import">
          ${icon('upload', 18)}
          <span>ZIPをインポートする</span>
        </button>
      </div>
    `;
    container.querySelector('#salmon-empty-import').onclick = () => openZipPicker();
    return;
  }

  const list = getFilteredAndSortedSalmon();
  const keywords = normalizeSearchText(keyword).split(/\s+/).filter(Boolean);
  const visibleList = list.slice(0, displayLimit);

  container.innerHTML = `
    <div class="list-toolbar">
      <div class="search-row">
        <div class="search-box">
          ${icon('search', 18)}
          <input type="search" id="salmon-search-input" value="${escHtml(keyword)}" placeholder="ステージ・プレイヤー名・オカシラ・日付で検索">
          ${keyword ? `<button type="button" class="icon-btn" id="salmon-search-clear" style="width:28px;height:28px;" aria-label="クリア">${icon('close', 16)}</button>` : ''}
        </div>
        <button type="button" class="btn ${filterCount ? 'btn-primary' : ''}" id="salmon-filter-btn">
          ${icon('filter', 16)}
          <span>絞り込み${filterCount ? ` (${filterCount})` : ''}</span>
        </button>
      </div>
      <div class="toolbar-actions">
        <div style="font-size:12px;color:var(--text-secondary);font-weight:600;">
          ${list.length} 件 ${list.length !== appState.salmonRuns.length ? `(全 ${appState.salmonRuns.length} 件中)` : ''}
        </div>
        <button type="button" class="btn btn-sm" id="salmon-sort-btn">
          ${icon('sort', 15)}
          <span>${sortOrder === 'desc' ? '新しい順' : '古い順'}</span>
        </button>
      </div>
    </div>

    ${visibleList.length === 0 ? `
      <div class="empty-state card">
        <div>条件に一致するサーモンラン記録がありません</div>
      </div>
    ` : `
      <div class="record-list">
        ${visibleList.map((rec, idx) => {
          const dangerText = rec.dangerPercent !== null ? `${rec.dangerPercent}%` : '';
          const gradeText = rec.gradeName
            ? (rec.gradePoint !== null ? `${rec.gradeName} ${rec.gradePoint}` : rec.gradeName)
            : '';
          const resultColor = rec.isClear ? 'var(--win)' : 'var(--lose)';

          return `
            <div class="card card-interactive salmon-card" data-salmon-idx="${idx}">
              <div class="salmon-card-top">
                <span>${highlightText(formatDateTime(rec.playedTime), keywords)}</span>
                <span style="font-weight:700;color:var(--text);">${highlightText(rec.stageName, keywords)}</span>
                <span>${escHtml(dangerText)}</span>
              </div>
              <div class="salmon-card-mid">
                <span style="font-weight:800;font-size:14px;color:${resultColor};">${escHtml(rec.resultLabel)}</span>
                <span style="font-size:12px;font-weight:700;color:var(--text-secondary);">${highlightText(gradeText, keywords)}</span>
                <div style="display:flex;align-items:center;gap:10px;">
                  <span class="egg-stat"><span class="egg-dot-gold"></span> ${rec.totalGolden}</span>
                  <span class="egg-stat"><span class="egg-dot-red"></span> ${rec.totalRed}</span>
                </div>
              </div>
              ${rec.okashiraName && rec.okashiraSuccess !== null ? `
                <div class="salmon-card-bottom">
                  <span style="font-weight:700;">${highlightText(rec.okashiraName, keywords)}</span>
                  <span style="font-weight:800;color:${rec.okashiraSuccess ? 'var(--win)' : 'var(--lose)'};">
                    ${rec.okashiraSuccess ? '成功' : '失敗'}
                  </span>
                </div>
              ` : ''}
            </div>
          `;
        }).join('')}
      </div>
      ${list.length > displayLimit ? `
        <div style="text-align:center;margin-top:14px;">
          <button type="button" class="btn" id="salmon-load-more">さらに表示 (${list.length - displayLimit} 件)</button>
        </div>
      ` : ''}
    `}
  `;

  const searchInput = container.querySelector('#salmon-search-input');
  if (searchInput) {
    searchInput.oninput = (e) => {
      const val = e.target.value;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        appState.salmonView.keyword = val;
        displayLimit = 80;
        renderSalmonTab();
        const nextInput = document.getElementById('salmon-search-input');
        if (nextInput) {
          nextInput.focus();
          nextInput.setSelectionRange(val.length, val.length);
        }
      }, 300);
    };
  }

  const clearBtn = container.querySelector('#salmon-search-clear');
  if (clearBtn) {
    clearBtn.onclick = () => {
      appState.salmonView.keyword = '';
      displayLimit = 80;
      renderSalmonTab();
    };
  }

  container.querySelector('#salmon-filter-btn').onclick = () => {
    openSalmonFilterSheet(() => {
      displayLimit = 80;
      renderSalmonTab();
    });
  };

  container.querySelector('#salmon-sort-btn').onclick = () => {
    appState.salmonView.sortOrder = sortOrder === 'desc' ? 'asc' : 'desc';
    renderSalmonTab();
  };

  container.querySelectorAll('[data-salmon-idx]').forEach((card) => {
    card.onclick = () => {
      const idx = Number(card.dataset.salmonIdx);
      pushSubscreen({
        id: 'salmon-detail',
        render: (el) => renderSalmonDetailSubscreen(el, list, idx)
      });
    };
  });

  const moreBtn = container.querySelector('#salmon-load-more');
  if (moreBtn) {
    moreBtn.onclick = () => {
      displayLimit += 80;
      renderSalmonTab();
    };
  }
}
