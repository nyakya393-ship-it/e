import { icon } from './icons.js';
import { appState } from '../core/state.js';
import { switchTab } from '../core/router.js';

const TABS = [
  { id: 'battle', label: 'バトル', icon: 'swords' },
  { id: 'salmon', label: 'サーモンラン', icon: 'fish' },
  { id: 'analysis', label: '分析', icon: 'analytics' }
];

export function renderNavigation() {
  const el = document.getElementById('app-nav');
  if (!el) return;

  el.innerHTML = TABS.map((t) => `
    <button type="button" class="nav-item ${appState.activeTab === t.id ? 'active' : ''}" data-tab="${t.id}">
      ${icon(t.icon, 22)}
      <span>${t.label}</span>
    </button>
  `).join('');

  el.querySelectorAll('.nav-item').forEach((btn) => {
    btn.onclick = () => switchTab(btn.dataset.tab);
  });
}
