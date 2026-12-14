import { STORES } from '../database/schema.js';
import { getAll, getByKey, putItem, deleteByKey, clearStore } from '../database/database.js';
import { showToast } from '../ui/toast.js';

const TEMP_MAX_BYTES = 4 * 1024 * 1024 * 1024; // 4GB
const TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const ACTIVE_SESSION_ID = 'active_import_session';

export async function cleanupExpiredImportTemp() {
  const items = await getAll(STORES.IMPORT_TEMP);
  const now = Date.now();
  let deletedCount = 0;

  for (const item of items) {
    const created = new Date(item.createdAt || 0).getTime();
    if (created && now - created > TTL_MS) {
      await deleteByKey(STORES.IMPORT_TEMP, item.id);
      deletedCount++;
      await putItem(STORES.IMPORT_HISTORY, {
        id: `auto_del_${now}_${Math.random().toString(36).slice(2, 7)}`,
        type: 'temp_auto_deleted',
        createdAt: new Date().toISOString(),
        message: '保存期間（30日）経過により一時保存されていた中断インポートデータを自動削除しました。'
      });
    }
  }

  if (deletedCount > 0) {
    showToast('30日経過した一時インポートデータを自動削除しました');
  }
}

export async function getTotalImportTempBytes() {
  const items = await getAll(STORES.IMPORT_TEMP);
  let total = 0;
  for (const item of items) {
    total += item.totalBytes || 0;
  }
  return total;
}

export async function saveImportTempSession(sessionData) {
  const existingTotal = await getTotalImportTempBytes();
  const current = await getByKey(STORES.IMPORT_TEMP, ACTIVE_SESSION_ID);
  const currentBytes = current?.totalBytes || 0;
  const nextTotal = existingTotal - currentBytes + (sessionData.totalBytes || 0);

  if (nextTotal > TEMP_MAX_BYTES) {
    throw new Error('TEMP_QUOTA_4GB_EXCEEDED');
  }

  await putItem(STORES.IMPORT_TEMP, {
    id: ACTIVE_SESSION_ID,
    ...sessionData,
    updatedAt: new Date().toISOString(),
    createdAt: current?.createdAt || new Date().toISOString()
  });
}

export async function getPendingImportSession() {
  return await getByKey(STORES.IMPORT_TEMP, ACTIVE_SESSION_ID);
}

export async function clearPendingImportSession() {
  await deleteByKey(STORES.IMPORT_TEMP, ACTIVE_SESSION_ID);
}

export async function clearAllImportTemp() {
  await clearStore(STORES.IMPORT_TEMP);
}
