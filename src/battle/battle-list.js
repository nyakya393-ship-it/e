import { appState, onStateEvent } from '../core/state.js';
import { pushSubscreen } from '../core/router.js';
import { icon, escHtml } from '../ui/icons.js';
import { formatDateTime, normalizeSearchText, highlightText } from '../ui/toast.js';
import { openZipPicker } from '../import/import-manager.js';
import { getFilteredAndSortedBattles, getActiveBattleFilterCount, openBattleFilterSheet } from './battle-filter.js';
import { renderBattleDetailSubscreen, buildInkBarHtml } from './battle-detail.js';

let searchTimer = null;
let displayLimit = 80;

export function initBattleList() {
  onStateEvent('recordsUpdated', () => {
    displayLimit = 80;
    renderBattleTab();
  });
  onStateEvent('tabChanged', (tab) => {
    if (tab === 'battle') renderBattleTab();
  });
  renderBattleTab();
}

export function renderBattleTab() {
  const container = document.getElementById('view-tab-battle');
  if (!container) return;

  const { keyword, sortOrder } = appState.battleView;
  const filterCount = getActiveBattleFilterCount();

  if (appState.battles.length === 0) {
    container.innerHTML = `
      <div class="empty-state card">
        ${icon('swords', 42)}
        <div style="font-size:16px;font-weight:800;">バトル記録がまだありません</div>
        <div style="font-size:13px;max-width:340px;">
          ホラガイベイからエクスポートしたZIPファイルを取り込むと、バトルの戦績や詳細な分析を閲覧できます。
        </div>
        <button type="button" class="btn btn-primary" id="battle-empty-import">
          ${icon('upload', 18)}
          <span>ZIPをインポートする</span>
        </button>
      </div>
    `;
    container.querySelector('#battle-empty-import').onclick = () => openZipPicker();
    return;
  }

  const list = getFilteredAndSortedBattles();
  const keywords = normalizeSearchText(keyword).split(/\s+/).filter(Boolean);
  const visibleList = list.slice(0, displayLimit);

  container.innerHTML = `
    <div class="list-toolbar">
      <div class="search-row">
        <div class="search-box">
          ${icon('search', 18)}
          <input type="search" id="battle-search-input" value="${escHtml(keyword)}" placeholder="プレイヤー名・ブキ・ステージ・日付で検索">
          ${keyword ? `<button type="button" class="icon-btn" id="battle-search-clear" style="width:28px;height:28px;" aria-label="クリア">${icon('close', 16)}</button>` : ''}
        </div>
        <button type="button" class="btn ${filterCount ? 'btn-primary' : ''}" id="battle-filter-btn">
          ${icon('filter', 16)}
          <span>絞り込み${filterCount ? ` (${filterCount})` : ''}</span>
        </button>
      </div>
      <div class="toolbar-actions">
        <div style="font-size:12px;color:var(--text-secondary);font-weight:600;">
          ${list.length} 件 ${list.length !== appState.battles.length ? `(全 ${appState.battles.length} 件中)` : ''}
        </div>
        <button type="button" class="btn btn-sm" id="battle-sort-btn">
          ${icon('sort', 15)}
          <span>${sortOrder === 'desc' ? '新しい順' : '古い順'}</span>
        </button>
      </div>
    </div>

    ${visibleList.length === 0 ? `
      <div class="empty-state card">
        <div>条件に一致するバトル記録がありません</div>
      </div>
    ` : `
      <div class="record-list" id="battle-record-list">
        ${visibleList.map((rec, idx) => {
          const j = rec.judgement || '';
          const judgeClass = j === 'WIN' ? 'pill-win' : (j === 'LOSE' || j === 'EXEMPTED_LOSE' ? 'pill-lose' : 'pill-draw');
          const modeDisplay = rec.eventName ? `${rec.modeLabel} · ${rec.eventName}` : rec.modeLabel;
          return `
            <div class="card card-interactive battle-card" data-battle-idx="${idx}">
              <div class="battle-card-top">
                <span>${highlightText(formatDateTime(rec.playedTime), keywords)}</span>
                <span class="pill ${judgeClass}">${escHtml(j || '-')}</span>
              </div>
              <div class="battle-card-mid">
                <div style="min-width:0;">
                  <div class="battle-card-mode">${highlightText(modeDisplay, keywords)}</div>
                  <div class="battle-card-rule">${highlightText(rec.ruleName, keywords)}</div>
                </div>
              </div>
              ${buildInkBarHtml(rec.raw)}
            </div>
          `;
        }).join('')}
      </div>
      ${list.length > displayLimit ? `
        <div style="text-align:center;margin-top:14px;">
          <button type="button" class="btn" id="battle-load-more">さらに表示 (${list.length - displayLimit} 件)</button>
        </div>
      ` : ''}
    `}
  `;

  const searchInput = container.querySelector('#battle-search-input');
  if (searchInput) {
    searchInput.oninput = (e) => {
      const val = e.target.value;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        appState.battleView.keyword = val;
        displayLimit = 80;
        renderBattleTab();
        // Keep focus at end
        const nextInput = document.getElementById('battle-search-input');
        if (nextInput) {
          nextInput.focus();
          nextInput.setSelectionRange(val.length, val.length);
        }
      }, 300);
    };
  }

  const clearBtn = container.querySelector('#battle-search-clear');
  if (clearBtn) {
    clearBtn.onclick = () => {
      appState.battleView.keyword = '';
      displayLimit = 80;
      renderBattleTab();
    };
  }

  container.querySelector('#battle-filter-btn').onclick = () => {
    openBattleFilterSheet(() => {
      displayLimit = 80;
      renderBattleTab();
    });
  };

  container.querySelector('#battle-sort-btn').onclick = () => {
    appState.battleView.sortOrder = sortOrder === 'desc' ? 'asc' : 'desc';
    renderBattleTab();
  };

  container.querySelectorAll('[data-battle-idx]').forEach((card) => {
    card.onclick = () => {
      const idx = Number(card.dataset.battleIdx);
      pushSubscreen({
        id: 'battle-detail',
        render: (el) => renderBattleDetailSubscreen(el, list, idx)
      });
    };
  });

  const moreBtn = container.querySelector('#battle-load-more');
  if (moreBtn) {
    moreBtn.onclick = () => {
      displayLimit += 80;
      renderBattleTab();
    };
  }
}
