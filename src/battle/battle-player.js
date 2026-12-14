import { openPlayerPanel, playerImgSlot } from '../ui/player-panel.js';
import { escHtml } from '../ui/icons.js';

function collectBattlePlayerImages(p) {
  const urls = [];
  if (p?.nameplate?.background?.image?.url) urls.push(p.nameplate.background.image.url);
  if (Array.isArray(p?.nameplate?.badges)) {
    p.nameplate.badges.forEach((b) => { if (b?.image?.url) urls.push(b.image.url); });
  }
  for (const gearKey of ['headGear', 'clothingGear', 'shoesGear']) {
    const g = p?.[gearKey];
    if (!g) continue;
    if (g.thumbnailImage?.url) urls.push(g.thumbnailImage.url);
    else if (g.originalImage?.url) urls.push(g.originalImage.url);
    if (g.primaryGearPower?.image?.url) urls.push(g.primaryGearPower.image.url);
    if (Array.isArray(g.additionalGearPowers)) {
      g.additionalGearPowers.forEach((ap) => { if (ap?.image?.url) urls.push(ap.image.url); });
    }
  }
  if (p?.weapon?.image?.url) urls.push(p.weapon.image.url);
  if (p?.weapon?.subWeapon?.image?.url) urls.push(p.weapon.subWeapon.image.url);
  if (p?.weapon?.specialWeapon?.image?.url) urls.push(p.weapon.specialWeapon.image.url);
  return urls;
}

function renderGearItem(entry, label, gear) {
  if (!gear) return '';
  const thumbUrl = gear.thumbnailImage?.url || gear.originalImage?.url || '';
  const mainPowerUrl = gear.primaryGearPower?.image?.url || '';
  const subPowers = Array.isArray(gear.additionalGearPowers) ? gear.additionalGearPowers : [];

  return `
    <div class="gear-row">
      ${thumbUrl ? playerImgSlot(entry, thumbUrl, gear.name || label, 'gear-thumb', 'width:40px;height:40px;') : ''}
      <div style="min-width:0;flex:1;">
        <div style="font-size:11px;color:var(--text-muted);">${escHtml(label)}</div>
        <div style="font-weight:700;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escHtml(gear.name || '')}</div>
      </div>
      <div class="gear-powers">
        ${mainPowerUrl ? playerImgSlot(entry, mainPowerUrl, gear.primaryGearPower?.name || '', 'gear-power-main', 'width:24px;height:24px;') : ''}
        ${subPowers.map((sp) => sp?.image?.url ? playerImgSlot(entry, sp.image.url, sp.name || '', 'gear-power-sub', 'width:18px;height:18px;') : '').join('')}
      </div>
    </div>
  `;
}

export function openBattlePlayerDetail(record, player, playerUniqueIdx) {
  const pid = player?.id || `idx_${playerUniqueIdx}`;
  const cacheKey = `battle:${record.hash}:${pid}`;
  const imageUrls = collectBattlePlayerImages(player);

  openPlayerPanel({
    cacheKey,
    title: player?.name || 'プレイヤー詳細',
    imageUrls,
    renderContent: (entry) => {
      const np = player?.nameplate;
      const bgUrl = np?.background?.image?.url || '';
      const badges = Array.isArray(np?.badges) ? np.badges.filter(Boolean) : [];
      const hasNameplate = Boolean(bgUrl || badges.length || player?.byname || player?.name);

      const npHtml = hasNameplate ? `
        <div class="nameplate-box">
          ${bgUrl ? playerImgSlot(entry, bgUrl, 'ネームプレート', 'nameplate-bg', 'position:absolute;inset:0;width:100%;height:100%;') : ''}
          <div class="nameplate-overlay">
            <div style="min-width:0;">
              ${player?.byname ? `<div style="font-size:11px;font-weight:700;">${escHtml(player.byname)}</div>` : ''}
              <div style="font-size:17px;font-weight:800;">${escHtml(player?.name || '')}${player?.nameId ? ` <span style="font-size:12px;opacity:0.85;">#${escHtml(player.nameId)}</span>` : ''}</div>
            </div>
            ${badges.length ? `
              <div class="nameplate-badges">
                ${badges.map((b) => b?.image?.url ? playerImgSlot(entry, b.image.url, '', '', 'width:28px;height:28px;') : '').join('')}
              </div>
            ` : ''}
          </div>
        </div>
      ` : '';

      // Gear
      const gearsHtml = [
        renderGearItem(entry, 'アタマ', player?.headGear),
        renderGearItem(entry, 'フク', player?.clothingGear),
        renderGearItem(entry, 'クツ', player?.shoesGear)
      ].filter(Boolean).join('');

      const gearSection = gearsHtml ? `
        <div class="card">
          <div style="font-weight:800;font-size:13px;margin-bottom:8px;">ギア</div>
          <div class="gear-grid">${gearsHtml}</div>
        </div>
      ` : '';

      // Weapon
      const w = player?.weapon;
      const weaponSection = w ? `
        <div class="card">
          <div style="font-weight:800;font-size:13px;margin-bottom:8px;">ブキ</div>
          <div style="display:flex;align-items:center;gap:12px;">
            ${w.image?.url ? playerImgSlot(entry, w.image.url, w.name || '', '', 'width:52px;height:52px;background:var(--bg-subtle);border-radius:10px;padding:4px;') : ''}
            <div style="flex:1;min-width:0;">
              <div style="font-weight:800;font-size:15px;">${escHtml(w.name || '')}</div>
              <div style="display:flex;gap:12px;margin-top:6px;flex-wrap:wrap;font-size:12px;color:var(--text-secondary);">
                ${w.subWeapon ? `<span style="display:inline-flex;align-items:center;gap:4px;">${w.subWeapon.image?.url ? playerImgSlot(entry, w.subWeapon.image.url, w.subWeapon.name || '', '', 'width:20px;height:20px;') : ''} サブ: ${escHtml(w.subWeapon.name || '')}</span>` : ''}
                ${w.specialWeapon ? `<span style="display:inline-flex;align-items:center;gap:4px;">${w.specialWeapon.image?.url ? playerImgSlot(entry, w.specialWeapon.image.url, w.specialWeapon.name || '', '', 'width:20px;height:20px;') : ''} スペシャル: ${escHtml(w.specialWeapon.name || '')}</span>` : ''}
              </div>
            </div>
          </div>
        </div>
      ` : '';

      // Stats
      const r = player?.result;
      const hasPaint = typeof player?.paint === 'number';
      const statItems = [];
      if (r && typeof r.kill === 'number') statItems.push({ label: 'キル', val: r.kill });
      if (r && typeof r.assist === 'number') statItems.push({ label: 'アシスト', val: r.assist });
      if (r && typeof r.death === 'number') statItems.push({ label: 'デス', val: r.death });
      if (r && typeof r.special === 'number') statItems.push({ label: 'スペシャル', val: r.special });
      if (hasPaint) statItems.push({ label: '塗り', val: `${player.paint}p` });

      const statsSection = statItems.length ? `
        <div class="card">
          <div style="font-weight:800;font-size:13px;margin-bottom:8px;">戦績</div>
          <div class="stats-row-${Math.min(5, statItems.length)}" style="display:grid;grid-template-columns:repeat(${statItems.length}, 1fr);gap:6px;">
            ${statItems.map((s) => `
              <div class="mini-stat-box">
                <div class="mini-stat-val">${escHtml(s.val)}</div>
                <div class="mini-stat-lbl">${escHtml(s.label)}</div>
              </div>
            `).join('')}
          </div>
        </div>
      ` : '';

      return `${npHtml}${gearSection}${weaponSection}${statsSection}`;
    }
  });
}
