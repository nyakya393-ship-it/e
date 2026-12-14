import { STORES } from './schema.js';
import { getAll } from './database.js';
import { appState, emitStateEvent } from '../core/state.js';

export async function requestStoragePersistence() {
  try {
    if (navigator.storage && typeof navigator.storage.persist === 'function') {
      return await navigator.storage.persist();
    }
  } catch {
    // ignore
  }
  return false;
}

export async function getStorageEstimate() {
  try {
    if (navigator.storage && typeof navigator.storage.estimate === 'function') {
      const est = await navigator.storage.estimate();
      return {
        usage: est.usage || 0,
        quota: est.quota || 0,
        supported: true
      };
    }
  } catch {
    // ignore
  }
  return { usage: 0, quota: 0, supported: false };
}

export async function checkStorageHeadroom(requiredBytes = 0) {
  const est = await getStorageEstimate();
  if (!est.supported || !est.quota) return { ok: true, est };
  const free = est.quota - est.usage;
  if (free < Math.max(requiredBytes, 5 * 1024 * 1024)) {
    return { ok: false, est, free };
  }
  return { ok: true, est, free };
}

export async function reloadRecordsIntoState() {
  const [battles, salmon] = await Promise.all([
    getAll(STORES.BATTLES),
    getAll(STORES.SALMON)
  ]);
  appState.battles = battles;
  appState.salmonRuns = salmon;
  emitStateEvent('recordsUpdated', {
    battleCount: battles.length,
    salmonCount: salmon.length
  });
}
