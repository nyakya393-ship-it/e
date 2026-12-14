const listeners = new Map();

export const appState = {
  activeTab: 'battle',
  battles: [],
  salmonRuns: [],
  battleView: {
    keyword: '',
    sortOrder: 'desc', // always resets to desc on restart
    scrollTop: 0,
    filters: {
      modes: [],
      rules: [],
      stages: [],
      weapons: [],
      results: [],
      dateFrom: '',
      dateTo: ''
    }
  },
  salmonView: {
    keyword: '',
    sortOrder: 'desc',
    scrollTop: 0,
    filters: {
      kinds: [],
      stages: [],
      results: [],
      dangerMin: '',
      dangerMax: '',
      grades: [],
      bosses: [],
      dateFrom: '',
      dateTo: ''
    }
  },
  analysisView: {
    mode: 'battle', // 'battle' | 'salmon'
    period: 'all', // 'all' | '7d' | '30d' | 'custom'
    dateFrom: '',
    dateTo: '',
    battleSubTab: 'all',
    salmonSubTab: 'all',
    rankingOrder: 'best' // 'best' | 'worst'
  }
};

export function onStateEvent(event, handler) {
  if (!listeners.has(event)) listeners.set(event, new Set());
  listeners.get(event).add(handler);
  return () => listeners.get(event)?.delete(handler);
}

export function emitStateEvent(event, payload) {
  const set = listeners.get(event);
  if (!set) return;
  for (const fn of set) {
    try {
      fn(payload);
    } catch (e) {
      console.error('Event handler error:', event, e);
    }
  }
}
