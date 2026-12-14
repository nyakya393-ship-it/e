import { icon, escHtml } from '../ui/icons.js';
import { formatDateTime } from '../ui/toast.js';
import { popSubscreen, replaceTopSubscreen } from '../core/router.js';
import { formatInkColor, getReadableTextColor } from '../import/json-parser.js';
import { lazyImgBox, hydrateLazyImages } from '../images/image-loader.js';
import { openBattlePlayerDetail } from './battle-player.js';

export function buildInkBarHtml(b) {
  const myTeam = b?.myTeam;
  const otherTeams = Array.isArray(b?.otherTeams) ? b.otherTeams : [];
  const teams = [myTeam, ...otherTeams].filter(Boolean);
  if (!teams.length) return '';

  const isTurf = b?.vsRule?.rule === 'TURF_WAR' || b?.vsRule?.rule === 'TRI_COLOR';
  const values = teams.map((t) => {
    if (isTurf && typeof t.result?.paintRatio === 'number') {
      return Math.max(0.01, t.result.paintRatio);
    }
    if (typeof t.result?.score === 'number') {
      return Math.max(1, t.result.score);
    }
    return 1;
  });

  const sum = values.reduce((a, c) => a + c, 0) || 1;

  return `
    <div class="ink-bar">
      ${teams.map((t, i) => {
        const pct = (values[i] / sum) * 100;
        const color = formatInkColor(t.color);
        return `<div class="ink-bar-seg" style="width:${pct.toFixed(2)}%;background:${color};"></div>`;
      }).join('')}
    </div>
  `;
}

function getTeamScoreText(b, team) {
  const rule = b?.vsRule?.rule || '';
  if (rule === 'TURF_WAR' || rule === 'TRI_COLOR') {
    if (typeof team?.result?.paintRatio === 'number') {
      return `${(team.result.paintRatio * 100).toFixed(1)}%`;
    }
    return '';
  }
  if (typeof team?.result?.score === 'number') {
    return `${team.result.score}`;
  }
  return '';
}

function renderTeamPlayers(record, team, teamLabel, baseIndexOffset) {
  if (!team || !Array.isArray(team.players) || !team.players.length) return '';
  const inkColor = formatInkColor(team.color);
  const textColor = getReadableTextColor(team.color);

  // If myTeam, sort myself to the very top while keeping others in original order
  let players = [...team.players];
  const selfIdx = players.findIndex((p) => p?.isMyself);
  if (selfIdx > 0) {
    const [self] = players.splice(selfIdx, 1);
    players.unshift(self);
  }

  return `
    <div class="team-section">
      <div class="team-header">
        <span>${escHtml(teamLabel)}</span>
      </div>
      <div class="card" style="padding:0;">
        ${players.map((p, idx) => {
          const r = p?.result;
          const hasStats = r && (typeof r.kill === 'number' || typeof r.death === 'number');
          const killTotal = r?.kill ?? '';
          const assistVal = r?.assist ?? '';
          const deathVal = r?.death ?? '';
          const spVal = r?.special ?? '';
          const paintVal = typeof p?.paint === 'number' ? p.paint : '';
          const weaponUrl = p?.weapon?.image?.url || '';

          return `
            <div class="player-row">
              <div class="weapon-frame" style="border-color:${inkColor};">
                ${weaponUrl ? lazyImgBox(weaponUrl, p?.weapon?.name || '', '', 'width:38px;height:38px;') : ''}
              </div>
              <div class="player-meta">
                <button type="button" class="player-name-btn" data-player-idx="${baseIndexOffset + idx}" style="background:${inkColor};color:${textColor};">
                  <span class="player-name-text">${escHtml(p?.name || '不明')}</span>
                </button>
                ${p?.byname ? `<div class="player-byname">${escHtml(p.byname)}</div>` : ''}
              </div>
              ${hasStats || paintVal !== '' ? `
                <div class="player-stats-grid">
                  ${killTotal !== '' ? `<div class="stat-col"><span class="stat-col-label">K</span>${killTotal}</div>` : ''}
                  ${assistVal !== '' ? `<div class="stat-col"><span class="stat-col-label">A</span>${assistVal}</div>` : ''}
                  ${deathVal !== '' ? `<div class="stat-col"><span class="stat-col-label">D</span>${deathVal}</div>` : ''}
                  ${spVal !== '' ? `<div class="stat-col"><span class="stat-col-label">SP</span>${spVal}</div>` : ''}
                  ${paintVal !== '' ? `<div class="stat-col"><span class="stat-col-label">P</span>${paintVal}</div>` : ''}
                </div>
              ` : ''}
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

export function renderBattleDetailSubscreen(container, recordsList, index) {
  const record = recordsList[index];
  if (!record) return;
  const b = record.raw;

  const prevExists = index > 0;
  const nextExists = index < recordsList.length - 1;

  const judgement = b?.judgement || 'UNKNOWN';
  const judgeClass = judgement === 'WIN' ? 'pill-win' : (judgement === 'LOSE' || judgement === 'EXEMPTED_LOSE' ? 'pill-lose' : 'pill-draw');
  const isKo = b?.knockout === 'WIN' || b?.knockout === 'LOSE';

  const myTeam = b?.myTeam;
  const otherTeams = Array.isArray(b?.otherTeams) ? b.otherTeams : [];
  const allTeams = [myTeam, ...otherTeams].filter(Boolean);
  const scoreSummary = allTeams.map((t) => getTeamScoreText(b, t)).filter(Boolean).join(' vs ');

  const stageUrl = b?.vsStage?.image?.url || '';
  const awards = Array.isArray(b?.awards) ? b.awards : [];

  // Flatten player map for click lookup in exact display order
  const orderedPlayers = [];
  if (myTeam && Array.isArray(myTeam.players)) {
    const mp = [...myTeam.players];
    const si = mp.findIndex((p) => p?.isMyself);
    if (si > 0) {
      const [s] = mp.splice(si, 1);
      mp.unshift(s);
    }
    orderedPlayers.push(...mp);
  }
  const otherStartOffset = orderedPlayers.length;
  otherTeams.forEach((ot) => {
    if (Array.isArray(ot.players)) orderedPlayers.push(...ot.players);
  });

  let currentOffset = otherStartOffset;
  const otherTeamsHtml = otherTeams.map((ot, i) => {
    const label = otherTeams.length > 1 ? `相手チーム ${i + 1}` : '相手チーム';
    const html = renderTeamPlayers(record, ot, label, currentOffset);
    currentOffset += Array.isArray(ot.players) ? ot.players.length : 0;
    return html;
  }).join('');

  container.innerHTML = `
    <div class="subscreen-header">
      <button type="button" class="icon-btn" id="bd-back" aria-label="戻る">${icon('back', 22)}</button>
      <div style="font-weight:700;font-size:13px;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
        ${escHtml(formatDateTime(record.playedTime))}
      </div>
      <div style="display:flex;align-items:center;gap:4px;">
        <button type="button" class="icon-btn" id="bd-prev" ${prevExists ? '' : 'disabled'} aria-label="前のバトル">${icon('chevronLeft', 22)}</button>
        <button type="button" class="icon-btn" id="bd-next" ${nextExists ? '' : 'disabled'} aria-label="次のバトル">${icon('chevronRight', 22)}</button>
      </div>
    </div>
    <div class="subscreen-body">
      <div class="subscreen-inner">
        <div class="detail-stage-card">
          ${stageUrl ? `<div class="detail-stage-img-wrap">${lazyImgBox(stageUrl, record.stageName, '', 'width:100%;height:100%;')}</div>` : ''}
          <div class="detail-stage-body">
            <div class="detail-result-row">
              <div>
                <div style="font-weight:800;font-size:15px;">${escHtml(record.modeLabel)}${record.eventName ? ` · ${escHtml(record.eventName)}` : ''}</div>
                <div style="font-size:13px;color:var(--text-secondary);">${escHtml(record.ruleName)} · ${escHtml(record.stageName)}</div>
              </div>
              <div style="text-align:right;">
                <span class="pill ${judgeClass}" style="font-size:13px;padding:4px 10px;">${escHtml(judgement)}</span>
                ${isKo ? '<div style="font-size:12px;font-weight:800;color:var(--lime);margin-top:3px;">ノックアウト!!</div>' : ''}
              </div>
            </div>
            ${scoreSummary ? `<div style="font-weight:800;font-size:14px;">${escHtml(scoreSummary)}</div>` : ''}
            ${buildInkBarHtml(b)}
          </div>
        </div>

        ${renderTeamPlayers(record, myTeam, '自チーム', 0)}
        ${otherTeamsHtml}

        ${awards.length ? `
          <div style="margin-top:14px;margin-bottom:16px;">
            <div class="team-header"><span>表彰</span></div>
            <div class="awards-list">
              ${awards.map((a) => `
                <div class="award-item">
                  <span style="color:${a.rank === 'GOLD' ? '#facc15' : '#cbd5e1'};display:inline-flex;">${icon('award', 20)}</span>
                  <span>${escHtml(a.name || '')}</span>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}
      </div>
    </div>
  `;

  hydrateLazyImages(container);

  container.querySelector('#bd-back').onclick = () => popSubscreen();
  const prevBtn = container.querySelector('#bd-prev');
  if (prevBtn && prevExists) {
    prevBtn.onclick = () => replaceTopSubscreen({
      render: (el) => renderBattleDetailSubscreen(el, recordsList, index - 1)
    });
  }
  const nextBtn = container.querySelector('#bd-next');
  if (nextBtn && nextExists) {
    nextBtn.onclick = () => replaceTopSubscreen({
      render: (el) => renderBattleDetailSubscreen(el, recordsList, index + 1)
    });
  }

  container.querySelectorAll('[data-player-idx]').forEach((btn) => {
    btn.onclick = () => {
      const idx = Number(btn.dataset.playerIdx);
      const player = orderedPlayers[idx];
      if (player) openBattlePlayerDetail(record, player, idx);
    };
  });
}
