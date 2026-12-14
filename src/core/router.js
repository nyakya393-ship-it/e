import { appState, emitStateEvent } from './state.js';
import { updateSettings } from './settings.js';
import { isModalLocked, isModalOpen, closeModal } from '../ui/modal.js';

const subscreenStack = [];
let playerPanelCloseHook = null;

export function registerPlayerPanelCloseHook(fn) {
  playerPanelCloseHook = fn;
}

export function switchTab(tabName) {
  if (!['battle', 'salmon', 'analysis'].includes(tabName)) return;

  // Save current scroll before leaving battle/salmon
  const mainEl = document.getElementById('app-main');
  if (mainEl) {
    if (appState.activeTab === 'battle') appState.battleView.scrollTop = mainEl.scrollTop;
    if (appState.activeTab === 'salmon') appState.salmonView.scrollTop = mainEl.scrollTop;
  }

  // Spec: タブ切り替え時はプレイヤー詳細パネルを閉じるが読み込みは継続
  if (typeof playerPanelCloseHook === 'function') {
    playerPanelCloseHook();
  }

  // Clear subscreens if any
  clearSubscreens(true);

  appState.activeTab = tabName;
  updateSettings({ lastTab: tabName });

  document.querySelectorAll('.tab-view').forEach((el) => el.classList.remove('active'));
  const target = document.getElementById(`view-tab-${tabName}`);
  if (target) target.classList.add('active');

  document.querySelectorAll('.nav-item').forEach((el) => {
    el.classList.toggle('active', el.dataset.tab === tabName);
  });

  if (mainEl) {
    if (tabName === 'battle') mainEl.scrollTop = appState.battleView.scrollTop || 0;
    else if (tabName === 'salmon') mainEl.scrollTop = appState.salmonView.scrollTop || 0;
    else mainEl.scrollTop = 0;
  }

  emitStateEvent('tabChanged', tabName);
}

export function pushSubscreen({ id, render }) {
  const layer = document.getElementById('subscreen-layer');
  if (!layer) return;

  // Save scroll position when opening detail from main list
  if (subscreenStack.length === 0) {
    const mainEl = document.getElementById('app-main');
    if (mainEl) {
      if (appState.activeTab === 'battle') appState.battleView.scrollTop = mainEl.scrollTop;
      if (appState.activeTab === 'salmon') appState.salmonView.scrollTop = mainEl.scrollTop;
    }
  }

  const el = document.createElement('div');
  el.className = 'subscreen';
  el.dataset.subId = id || `sub-${Date.now()}`;
  layer.appendChild(el);
  layer.classList.add('open');
  layer.setAttribute('aria-hidden', 'false');

  render(el);

  // Trigger slide-in
  requestAnimationFrame(() => {
    el.classList.add('visible');
  });

  // Swipe right to go back
  attachSwipeBack(el);

  subscreenStack.push({ id: el.dataset.subId, el });
  try {
    history.pushState({ horagaiSub: el.dataset.subId }, '');
  } catch {
    // ignore history errors in sandboxed frames
  }
}

export function replaceTopSubscreen({ render }) {
  if (subscreenStack.length === 0) {
    pushSubscreen({ render });
    return;
  }
  const top = subscreenStack[subscreenStack.length - 1];
  top.el.innerHTML = '';
  render(top.el);
}

export function popSubscreen() {
  if (subscreenStack.length === 0) return;
  const top = subscreenStack.pop();
  top.el.classList.remove('visible');

  const layer = document.getElementById('subscreen-layer');
  setTimeout(() => {
    top.el.remove();
    if (subscreenStack.length === 0 && layer) {
      layer.classList.remove('open');
      layer.setAttribute('aria-hidden', 'true');
      // Restore scroll position
      const mainEl = document.getElementById('app-main');
      if (mainEl) {
        if (appState.activeTab === 'battle') mainEl.scrollTop = appState.battleView.scrollTop || 0;
        if (appState.activeTab === 'salmon') mainEl.scrollTop = appState.salmonView.scrollTop || 0;
      }
    }
  }, 260);
}

export function clearSubscreens(immediate = false) {
  const layer = document.getElementById('subscreen-layer');
  while (subscreenStack.length > 0) {
    const item = subscreenStack.pop();
    if (immediate) item.el.remove();
    else {
      item.el.classList.remove('visible');
      setTimeout(() => item.el.remove(), 260);
    }
  }
  if (layer) {
    layer.classList.remove('open');
    layer.setAttribute('aria-hidden', 'true');
  }
}

function attachSwipeBack(el) {
  let startX = 0;
  let startY = 0;
  let tracking = false;

  el.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    if (t.clientX < 44) {
      startX = t.clientX;
      startY = t.clientY;
      tracking = true;
    }
  }, { passive: true });

  el.addEventListener('touchend', (e) => {
    if (!tracking) return;
    tracking = false;
    const t = e.changedTouches[0];
    const dx = t.clientX - startX;
    const dy = Math.abs(t.clientY - startY);
    if (dx > 75 && dy < 60) {
      popSubscreen();
    }
  }, { passive: true });
}

export function initRouterBackHandler() {
  window.addEventListener('popstate', () => {
    if (isModalOpen()) {
      if (!isModalLocked()) {
        closeModal();
      } else {
        // Re-push state so locked completion modal isn't closed by hardware back
        try { history.pushState({ lockedModal: true }, ''); } catch {}
      }
      return;
    }
    const playerLayer = document.getElementById('player-panel-layer');
    if (playerLayer && playerLayer.classList.contains('open')) {
      if (typeof playerPanelCloseHook === 'function') playerPanelCloseHook();
      return;
    }
    if (subscreenStack.length > 0) {
      popSubscreen();
    }
  });
}
