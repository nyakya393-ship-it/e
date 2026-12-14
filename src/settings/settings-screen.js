import { icon } from '../ui/icons.js';
import { pushSubscreen, popSubscreen } from '../core/router.js';
import { getSettings, updateSettings } from '../core/settings.js';
import { renderHeader } from '../ui/header.js';
import { renderDataManagementSubscreen } from './data-management.js';
import { renderTrashSubscreen } from './trash-screen.js';
import { renderAppInfoSubscreen } from './app-info.js';

export function openSettingsScreen() {
  pushSubscreen({
    id: 'settings-top',
    render: (el) => renderSettingsTop(el)
  });
}

function renderSettingsTop(container) {
  container.innerHTML = `
    <div class="subscreen-header">
      <button type="button" class="icon-btn" id="st-back" aria-label="戻る">${icon('back', 22)}</button>
      <div style="font-weight:800;font-size:15px;flex:1;">設定</div>
    </div>
    <div class="subscreen-body">
      <div class="subscreen-inner">
        <div class="settings-grid">
          <div class="card card-interactive settings-menu-card" id="st-app">
            <div>
              <div style="font-weight:800;font-size:15px;">アプリ設定</div>
              <div style="font-size:12px;color:var(--text-secondary);">テーマ・画面遷移アニメーション</div>
            </div>
            ${icon('chevronRight', 20)}
          </div>

          <div class="card card-interactive settings-menu-card" id="st-data">
            <div>
              <div style="font-weight:800;font-size:15px;">データ管理</div>
              <div style="font-size:12px;color:var(--text-secondary);">容量・バックアップ・復元・削除・画像キャッシュ</div>
            </div>
            ${icon('chevronRight', 20)}
          </div>

          <div class="card card-interactive settings-menu-card" id="st-trash">
            <div>
              <div style="font-weight:800;font-size:15px;">ゴミ箱</div>
              <div style="font-size:12px;color:var(--text-secondary);">削除済み記録の確認・復元・JSON閲覧</div>
            </div>
            ${icon('chevronRight', 20)}
          </div>

          <div class="card card-interactive settings-menu-card" id="st-info">
            <div>
              <div style="font-weight:800;font-size:15px;">アプリ情報</div>
              <div style="font-size:12px;color:var(--text-secondary);">バージョン・更新履歴・アプリについて</div>
            </div>
            ${icon('chevronRight', 20)}
          </div>
        </div>
      </div>
    </div>
  `;

  container.querySelector('#st-back').onclick = () => popSubscreen();
  container.querySelector('#st-app').onclick = () => {
    pushSubscreen({ id: 'app-settings', render: (el) => renderAppSettingsSubscreen(el) });
  };
  container.querySelector('#st-data').onclick = () => {
    pushSubscreen({ id: 'data-management', render: (el) => renderDataManagementSubscreen(el) });
  };
  container.querySelector('#st-trash').onclick = () => {
    pushSubscreen({ id: 'trash', render: (el) => renderTrashSubscreen(el) });
  };
  container.querySelector('#st-info').onclick = () => {
    pushSubscreen({ id: 'app-info', render: (el) => renderAppInfoSubscreen(el) });
  };
}

function renderAppSettingsSubscreen(container) {
  const s = getSettings();

  container.innerHTML = `
    <div class="subscreen-header">
      <button type="button" class="icon-btn" id="as-back" aria-label="戻る">${icon('back', 22)}</button>
      <div style="font-weight:800;font-size:15px;flex:1;">アプリ設定</div>
    </div>
    <div class="subscreen-body">
      <div class="subscreen-inner">
        <div class="card">
          <div class="setting-row">
            <div>
              <div style="font-weight:700;">テーマ</div>
              <div style="font-size:12px;color:var(--text-secondary);">ライト・ダークテーマを切り替え</div>
            </div>
            <div class="chip-group">
              <button type="button" class="chip ${s.theme === 'light' ? 'active' : ''}" id="as-theme-light">ライト</button>
              <button type="button" class="chip ${s.theme !== 'light' ? 'active' : ''}" id="as-theme-dark">ダーク</button>
            </div>
          </div>

          <div class="setting-row">
            <div>
              <div style="font-weight:700;">画面遷移アニメーション</div>
              <div style="font-size:12px;color:var(--text-secondary);">OSの動きの軽減設定がある場合はそちらが優先されます</div>
            </div>
            <button type="button" class="chip ${s.animations ? 'active' : ''}" id="as-anim-toggle">
              ${s.animations ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>
      </div>
    </div>
  `;

  container.querySelector('#as-back').onclick = () => popSubscreen();
  container.querySelector('#as-theme-light').onclick = () => {
    updateSettings({ theme: 'light' });
    renderHeader();
    renderAppSettingsSubscreen(container);
  };
  container.querySelector('#as-theme-dark').onclick = () => {
    updateSettings({ theme: 'dark' });
    renderHeader();
    renderAppSettingsSubscreen(container);
  };
  container.querySelector('#as-anim-toggle').onclick = () => {
    updateSettings({ animations: !getSettings().animations });
    renderAppSettingsSubscreen(container);
  };
}
