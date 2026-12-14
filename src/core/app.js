import { applyVisualSettings, getSettings } from './settings.js';
import { switchTab, initRouterBackHandler } from './router.js';
import { openDB } from '../database/database.js';
import { reloadRecordsIntoState } from '../database/storage.js';
import { renderHeader, registerSettingsOpener } from '../ui/header.js';
import { renderNavigation } from '../ui/navigation.js';
import { initZipInputListener, checkAndOfferResumeImport, isImportRunning } from '../import/import-manager.js';
import { cleanupExpiredImportTemp } from '../import/import-resume.js';
import { initBattleList } from '../battle/battle-list.js';
import { initSalmonList } from '../salmon/salmon-list.js';
import { initAnalysisTab } from '../analysis/battle-analysis.js';
import { openSettingsScreen } from '../settings/settings-screen.js';

async function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    try {
      await navigator.serviceWorker.register('./service-worker.js');
    } catch {
      // Service Worker registration can fail on file:// or restricted frames; ignore safely
    }
  }
}

async function bootstrap() {
  applyVisualSettings();
  registerSettingsOpener(openSettingsScreen);

  renderHeader();
  renderNavigation();
  initRouterBackHandler();
  initZipInputListener();

  window.addEventListener('beforeunload', (e) => {
    if (isImportRunning()) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  await registerServiceWorker();
  await openDB();
  await cleanupExpiredImportTemp();
  await reloadRecordsIntoState();

  initBattleList();
  initSalmonList();
  initAnalysisTab();

  const lastTab = getSettings().lastTab || 'battle';
  switchTab(lastTab);

  await checkAndOfferResumeImport();
}

document.addEventListener('DOMContentLoaded', () => {
  bootstrap().catch((err) => {
    console.error('Horagai Bay Viewer bootstrap error:', err);
  });
});
