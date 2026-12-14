import { escHtml } from '../ui/icons.js';
import { lazyImgBox } from '../images/image-loader.js';

const WATER_LEVEL_LABELS = {
  0: '干潮',
  1: '通常',
  2: '満潮'
};

const BOSS_GAME_ORDER = [
  'バクダン',
  'カタパッド',
  'テッパン',
  'ヘビ',
  'タワー',
  'モグラ',
  'コウモリ',
  'ハシラ',
  'ダイバー',
  'ナベブタ',
  'テッキュウ',
  'キンシャケ',
  'ドロシャケ',
  'グリル',
  'ハコビヤ'
];

const EXCLUDED_ENEMIES = new Set(['シャケ', 'コジャケ', 'ドスコイ', 'タマヒロイ']);

export function renderWaveCardsHtml(record) {
  const c = record.raw;
  const waves = Array.isArray(c?.waveResults) ? c.waveResults : [];
  if (!waves.length) return '';

  // 4 players: myself first, then memberResults
  const members = [
    ...(c?.myResult ? [{ mr: c.myResult, isSelf: true, idx: 0 }] : []),
    ...(Array.isArray(c?.memberResults) ? c.memberResults.map((mr, i) => ({ mr, isSelf: false, idx: i + 1 })) : [])
  ];

  return waves.map((w, wIdx) => {
    const waveNum = w.waveNumber ?? (wIdx + 1);
    const delivered = w.teamDeliverCount ?? '-';
    const norm = w.deliverNorm ?? '-';
    const waterLabel = WATER_LEVEL_LABELS[w.waterLevel] || '-';
    const eventName = w.eventWave?.name || '';

    const playersHtml = members.map(({ mr, isSelf, idx }) => {
      const pName = mr?.player?.name || '不明';
      const weapon = Array.isArray(mr?.weapons) ? mr.weapons[wIdx] : null;
      const sp = mr?.specialWeapon || null;

      return `
        <div class="salmon-wave-player-row ${isSelf ? 'is-self' : ''}">
          <div style="text-align:left;">
            <button type="button" class="player-name-btn" data-sm-player-idx="${idx}" style="padding:1px 4px;">
              <span class="player-name-text">${escHtml(pName)}</span>
            </button>
          </div>
          <div class="salmon-wave-player-imgs">
            ${weapon ? `
              <div class="salmon-weapon-chip">
                ${weapon.image?.url ? lazyImgBox(weapon.image.url, weapon.name || '', '', 'width:26px;height:26px;') : ''}
                <span>${escHtml(weapon.name || '')}</span>
              </div>
            ` : ''}
            ${sp?.image?.url ? `
              <div style="margin-left:auto;">
                ${lazyImgBox(sp.image.url, sp.name || 'スペシャル', 'salmon-special-img', 'width:26px;height:26px;')}
              </div>
            ` : ''}
          </div>
        </div>
      `;
    }).join('');

    return `
      <div class="card wave-card">
        <div class="wave-card-header">
          <div style="font-weight:800;font-size:15px;">WAVE ${escHtml(waveNum)}</div>
          <div style="font-weight:800;font-size:14px;">${escHtml(delivered)} / ${escHtml(norm)}</div>
          <span class="pill">${escHtml(waterLabel)}</span>
          ${eventName ? `<span class="pill" style="background:var(--salmon-soft);color:var(--salmon);">${escHtml(eventName)}</span>` : ''}
        </div>
        <div>
          ${playersHtml}
        </div>
      </div>
    `;
  }).join('');
}

export function renderBossAndOkashiraHtml(record) {
  const c = record.raw;
  const enemyResults = Array.isArray(c?.enemyResults) ? c.enemyResults : [];

  const bosses = enemyResults.filter((er) => {
    const name = er?.enemy?.name || '';
    const count = Number(er?.teamDefeatCount || 0);
    if (!name || count <= 0) return false;
    if (EXCLUDED_ENEMIES.has(name)) return false;
    return true;
  }).sort((a, b) => {
    const ia = BOSS_GAME_ORDER.indexOf(a.enemy.name);
    const ib = BOSS_GAME_ORDER.indexOf(b.enemy.name);
    return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
  });

  const bossesHtml = bosses.length ? `
    <div style="margin-top:14px;">
      <div class="team-header"><span>オオモノシャケ討伐数</span></div>
      <div class="boss-grid">
        ${bosses.map((er) => `
          <div class="boss-item">
            ${er.enemy?.image?.url ? lazyImgBox(er.enemy.image.url, er.enemy.name, '', 'width:32px;height:32px;') : ''}
            <div style="min-width:0;flex:1;">
              <div style="font-size:12px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escHtml(er.enemy.name)}</div>
              <div style="font-size:13px;font-weight:800;">${er.teamDefeatCount}</div>
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  ` : '';

  // Okashira right after boss list (only if success/fail exists)
  let okashiraHtml = '';
  const brList = [];
  if (c?.bossResult && c.bossResult.boss?.name && typeof c.bossResult.hasDefeatBoss === 'boolean') {
    brList.push(c.bossResult);
  } else if (Array.isArray(c?.bossResults) && c.bossResults.length > 0) {
    c.bossResults.forEach((br) => {
      if (br?.boss?.name && typeof br.hasDefeatBoss === 'boolean') brList.push(br);
    });
  }

  if (brList.length > 0) {
    okashiraHtml = `
      <div style="margin-top:12px;margin-bottom:16px;">
        <div class="team-header"><span>オカシラシャケ</span></div>
        <div style="display:flex;flex-direction:column;gap:6px;">
          ${brList.map((br) => {
            const ok = br.hasDefeatBoss;
            return `
              <div class="card" style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;">
                <div style="display:flex;align-items:center;gap:10px;">
                  ${br.boss?.image?.url ? lazyImgBox(br.boss.image.url, br.boss.name, '', 'width:36px;height:36px;') : ''}
                  <span style="font-weight:800;font-size:14px;">${escHtml(br.boss.name)}</span>
                </div>
                <span class="pill ${ok ? 'pill-salmon-clear' : 'pill-salmon-fail'}">${ok ? '成功' : '失敗'}</span>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  return `${bossesHtml}${okashiraHtml}`;
}
