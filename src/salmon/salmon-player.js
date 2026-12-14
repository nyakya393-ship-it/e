import { openPlayerPanel, playerImgSlot } from '../ui/player-panel.js';
import { escHtml } from '../ui/icons.js';

function collectSalmonPlayerImages(memberResult) {
  const urls = [];
  const p = memberResult?.player;
  if (p?.nameplate?.background?.image?.url) urls.push(p.nameplate.background.image.url);
  if (Array.isArray(p?.nameplate?.badges)) {
    p.nameplate.badges.forEach((b) => { if (b?.image?.url) urls.push(b.image.url); });
  }
  if (Array.isArray(memberResult?.weapons)) {
    memberResult.weapons.forEach((w) => { if (w?.image?.url) urls.push(w.image.url); });
  }
  if (memberResult?.specialWeapon?.image?.url) {
    urls.push(memberResult.specialWeapon.image.url);
  }
  return urls;
}

export function openSalmonPlayerDetail(record, memberResult, memberIdx) {
  const p = memberResult?.player || {};
  const pid = p.id || `sm_${memberIdx}`;
  const cacheKey = `salmon:${record.hash}:${pid}`;
  const imageUrls = collectSalmonPlayerImages(memberResult);

  openPlayerPanel({
    cacheKey,
    title: p.name || 'プレイヤー詳細',
    imageUrls,
    renderContent: (entry) => {
      // 1. Nameplate (omit whole area if no image)
      const bgUrl = p?.nameplate?.background?.image?.url || '';
      const badges = Array.isArray(p?.nameplate?.badges) ? p.nameplate.badges.filter(Boolean) : [];
      const npHtml = bgUrl ? `
        <div class="nameplate-box">
          ${playerImgSlot(entry, bgUrl, 'ネームプレート', 'nameplate-bg', 'position:absolute;inset:0;width:100%;height:100%;')}
          ${badges.length ? `
            <div class="nameplate-overlay" style="justify-content:flex-end;">
              <div class="nameplate-badges">
                ${badges.map((b) => b?.image?.url ? playerImgSlot(entry, b.image.url, '', '', 'width:28px;height:28px;') : '').join('')}
              </div>
            </div>
          ` : ''}
        </div>
      ` : '';

      // 2. Byname & Name (byname in single horizontal scrollable row)
      const bynames = Array.isArray(p.byname) ? p.byname : (p.byname ? [p.byname] : []);
      const nameHtml = `
        <div class="card">
          ${bynames.length ? `
            <div class="byname-scroll">
              ${bynames.map((bn) => `<span class="pill">${escHtml(bn)}</span>`).join('')}
            </div>
          ` : ''}
          <div style="font-size:18px;font-weight:800;margin-top:${bynames.length ? '6px' : '0'};">
            ${escHtml(p.name || '不明')}${p.nameId ? ` <span style="font-size:12px;color:var(--text-muted);">#${escHtml(p.nameId)}</span>` : ''}
          </div>
        </div>
      `;

      // 3. Weapons & Special (no subweapon; special is image only)
      const weapons = Array.isArray(memberResult?.weapons) ? memberResult.weapons : [];
      const sp = memberResult?.specialWeapon;
      const weaponHtml = `
        <div class="card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px;">
            <span style="font-weight:800;font-size:13px;">ブキ</span>
            ${sp?.image?.url ? playerImgSlot(entry, sp.image.url, sp.name || 'スペシャル', 'salmon-special-img', 'width:30px;height:30px;') : ''}
          </div>
          <div style="display:flex;flex-direction:column;gap:6px;">
            ${weapons.map((w, wi) => `
              <div style="display:flex;align-items:center;gap:8px;">
                <span style="font-size:11px;color:var(--text-muted);width:26px;">W${wi + 1}</span>
                ${w?.image?.url ? playerImgSlot(entry, w.image.url, w.name || '', '', 'width:32px;height:32px;background:var(--bg-subtle);border-radius:6px;padding:2px;') : ''}
                <span style="font-size:13px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;">${escHtml(w?.name || '')}</span>
              </div>
            `).join('')}
          </div>
        </div>
      `;

      // 4. Job Stats (Golden, Red, Deaths, Rescues; horizontal row, keep row even if missing, NO heading "バイト戦績")
      const golden = memberResult?.goldenDeliverCount ?? '-';
      const red = memberResult?.deliverCount ?? '-';
      const deaths = memberResult?.rescuedCount ?? '-';
      const rescues = memberResult?.rescueCount ?? '-';

      const statsHtml = `
        <div class="card">
          <div class="stats-row-4">
            <div class="mini-stat-box">
              <div class="mini-stat-val"><span class="egg-dot-gold"></span> ${escHtml(golden)}</div>
              <div class="mini-stat-lbl">金イクラ</div>
            </div>
            <div class="mini-stat-box">
              <div class="mini-stat-val"><span class="egg-dot-red"></span> ${escHtml(red)}</div>
              <div class="mini-stat-lbl">赤イクラ</div>
            </div>
            <div class="mini-stat-box">
              <div class="mini-stat-val">${escHtml(deaths)}</div>
              <div class="mini-stat-lbl">デス</div>
            </div>
            <div class="mini-stat-box">
              <div class="mini-stat-val">${escHtml(rescues)}</div>
              <div class="mini-stat-lbl">救助</div>
            </div>
          </div>
        </div>
      `;

      return `${npHtml}${nameHtml}${weaponHtml}${statsHtml}`;
    }
  });
}
