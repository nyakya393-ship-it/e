import { icon } from './icons.js';
import { getSettings, updateSettings } from '../core/settings.js';
import { openZipPicker } from '../import/import-manager.js';

let settingsOpenHandler = null;

export function registerSettingsOpener(fn) {
  settingsOpenHandler = fn;
}

export function renderHeader() {
  const el = document.getElementById('app-header');
  if (!el) return;

  const isDark = getSettings().theme !== 'light';

  el.innerHTML = `
    <div class="header-brand">
      <img src="./assets/icons/icon-192.png" alt="Horagai Bay Viewer" class="header-logo">
      <div class="header-title">Horagai Bay Viewer</div>
    </div>
    <div class="header-actions">
      <button type="button" class="btn btn-primary btn-sm" id="hdr-import-btn" aria-label="ZIPインポート">
        ${icon('upload', 16)}
        <span>ZIP取込</span>
      </button>
      <button type="button" class="icon-btn" id="hdr-theme-btn" aria-label="テーマ切り替え" title="テーマ切り替え">
        ${icon(isDark ? 'sun' : 'theme', 20)}
      </button>
      <button type="button" class="icon-btn" id="hdr-settings-btn" aria-label="設定" title="設定">
        ${icon('settings', 20)}
      </button>
    </div>
  `;

  el.querySelector('#hdr-import-btn').onclick = () => openZipPicker();
  el.querySelector('#hdr-theme-btn').onclick = () => {
    const next = getSettings().theme === 'light' ? 'dark' : 'light';
    updateSettings({ theme: next });
    renderHeader();
  };
  el.querySelector('#hdr-settings-btn').onclick = () => {
    if (typeof settingsOpenHandler === 'function') settingsOpenHandler();
  };
}
