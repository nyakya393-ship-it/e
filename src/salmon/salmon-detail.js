import { icon, escHtml } from '../ui/icons.js';
import { formatDateTime } from '../ui/toast.js';
import { popSubscreen, replaceTopSubscreen } from '../core/router.js';
import { lazyImgBox, hydrateLazyImages } from '../images/image-loader.js';
import { renderWaveCardsHtml, renderBossAndOkashiraHtml } from './salmon-wave.js';
import { openSalmonPlayerDetail } from './salmon-player.js';

export function renderSalmonDetailSubscreen(container, recordsList, index) {
  const record = recordsList[index];
  if (!record) return;
  const c = record.raw;

  const prevExists = index > 0;
  const nextExists = index < recordsList.length - 1;
  const stageUrl = c?.coopStage?.image?.url || '';
  const dangerText = record.dangerPercent !== null ? `${record.dangerPercent}%` : '-';
  const gradeText = record.gradeName
    ? (record.gradePoint !== null ? `${record.gradeName} ${record.gradePoint}` : record.gradeName)
    : '-';

  const members = [
    ...(c?.myResult ? [c.myResult] : []),
    ...(Array.isArray(c?.memberResults) ? c.memberResults : [])
  ];

  container.innerHTML = `
    <div class="subscreen-header">
      <button type="button" class="icon-btn" id="sd-back" aria-label="戻る">${icon('back', 22)}</button>
      <div style="font-weight:700;font-size:13px;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
        ${escHtml(formatDateTime(record.playedTime))}
      </div>
      <div style="display:flex;align-items:center;gap:4px;">
        <button type="button" class="icon-btn" id="sd-prev" ${prevExists ? '' : 'disabled'} aria-label="前のバイト">${icon('chevronLeft', 22)}</button>
        <button type="button" class="icon-btn" id="sd-next" ${nextExists ? '' : 'disabled'} aria-label="次のバイト">${icon('chevronRight', 22)}</button>
      </div>
    </div>
    <div class="subscreen-body">
      <div class="subscreen-inner">
        <div class="detail-stage-card">
          ${stageUrl ? `<div class="detail-stage-img-wrap">${lazyImgBox(stageUrl, record.stageName, '', 'width:100%;height:100%;')}</div>` : ''}
          <div class="detail-stage-body">
            <div class="detail-result-row">
              <div>
                <div style="font-weight:800;font-size:15px;">${escHtml(record.stageName)}</div>
                <div style="font-size:13px;color:var(--text-secondary);">${escHtml(record.kindLabel)} · 危険度 ${escHtml(dangerText)}</div>
              </div>
              <span class="pill ${record.isClear ? 'pill-salmon-clear' : 'pill-salmon-fail'}" style="font-size:13px;padding:4px 10px;">
                ${escHtml(record.resultLabel)}
              </span>
            </div>
            <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;padding-top:6px;border-top:1px solid var(--border);font-size:13px;font-weight:700;">
              <span>評価: ${escHtml(gradeText)}</span>
              <span>危険度: ${escHtml(dangerText)}</span>
              <span class="egg-stat"><span class="egg-dot-gold"></span> ${record.totalGolden}</span>
              <span class="egg-stat"><span class="egg-dot-red"></span> ${record.totalRed}</span>
            </div>
          </div>
        </div>

        ${renderWaveCardsHtml(record)}
        ${renderBossAndOkashiraHtml(record)}
      </div>
    </div>
  `;

  hydrateLazyImages(container);

  container.querySelector('#sd-back').onclick = () => popSubscreen();
  const prevBtn = container.querySelector('#sd-prev');
  if (prevBtn && prevExists) {
    prevBtn.onclick = () => replaceTopSubscreen({
      render: (el) => renderSalmonDetailSubscreen(el, recordsList, index - 1)
    });
  }
  const nextBtn = container.querySelector('#sd-next');
  if (nextBtn && nextExists) {
    nextBtn.onclick = () => replaceTopSubscreen({
      render: (el) => renderSalmonDetailSubscreen(el, recordsList, index + 1)
    });
  }

  container.querySelectorAll('[data-sm-player-idx]').forEach((btn) => {
    btn.onclick = () => {
      const idx = Number(btn.dataset.smPlayerIdx);
      const member = members[idx];
      if (member) openSalmonPlayerDetail(record, member, idx);
    };
  });
}
