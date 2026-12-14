import { STORES } from './schema.js';
import { getAll, getByKey, putItem, putMany, deleteByKey, deleteMany } from './database.js';
import { getSettings } from '../core/settings.js';
import { reloadRecordsIntoState } from './storage.js';

export async function getTrashItems() {
  const items = await getAll(STORES.TRASH);
  return items.sort((a, b) => new Date(b.deletedAt).getTime() - new Date(a.deletedAt).getTime());
}

export async function getTrashUsage() {
  const items = await getTrashItems();
  let usedBytes = 0;
  for (const item of items) {
    usedBytes += item.byteSize || 0;
  }
  const limitBytes = getSettings().trashLimitBytes || (500 * 1024 * 1024);
  const ratio = limitBytes > 0 ? usedBytes / limitBytes : 0;
  return {
    count: items.length,
    usedBytes,
    limitBytes,
    ratio,
    percent: Math.min(100, Math.round(ratio * 100))
  };
}

export async function moveRecordsToTrash(category, records) {
  if (!records || !records.length) return { moved: 0, blocked: false };

  const usage = await getTrashUsage();
  if (usage.ratio >= 1) {
    return { moved: 0, blocked: true, reason: 'ゴミ箱の使用量が上限 (100%) に達しているため移動できません。ゴミ箱を整理してください。' };
  }

  const trashItems = [];
  const hashesToDelete = [];
  let addedBytes = 0;

  for (const rec of records) {
    const orig = await getByKey(STORES.ORIGINALS, rec.hash);
    const rawJson = orig ? orig.rawJson : '';
    const byteSize = (rawJson ? rawJson.length * 2 : 0) + JSON.stringify(rec).length * 2;

    if (usage.usedBytes + addedBytes + byteSize > usage.limitBytes) {
      if (trashItems.length === 0) {
        return { moved: 0, blocked: true, reason: 'ゴミ箱の空き容量が不足しています（上限100%超過）。' };
      }
      break;
    }

    addedBytes += byteSize;
    trashItems.push({
      hash: rec.hash,
      category, // 'battle' | 'salmon'
      record: rec,
      original: orig || null,
      byteSize,
      deletedAt: new Date().toISOString()
    });
    hashesToDelete.push(rec.hash);
  }

  const targetStore = category === 'battle' ? STORES.BATTLES : STORES.SALMON;
  await putMany(STORES.TRASH, trashItems);
  await deleteMany(targetStore, hashesToDelete);
  await deleteMany(STORES.ORIGINALS, hashesToDelete);
  await reloadRecordsIntoState();

  const newUsage = await getTrashUsage();
  return {
    moved: trashItems.length,
    blocked: trashItems.length < records.length,
    usage: newUsage
  };
}

export async function restoreFromTrash(hashes) {
  if (!hashes || !hashes.length) return { restored: 0, skipped: 0 };
  let restored = 0;
  let skipped = 0;

  for (const hash of hashes) {
    const item = await getByKey(STORES.TRASH, hash);
    if (!item) continue;

    const targetStore = item.category === 'battle' ? STORES.BATTLES : STORES.SALMON;
    const existing = await getByKey(targetStore, hash);
    if (existing) {
      skipped++;
    } else {
      await putItem(targetStore, item.record);
      if (item.original) {
        await putItem(STORES.ORIGINALS, item.original);
      }
      restored++;
    }
    await deleteByKey(STORES.TRASH, hash);
  }

  await reloadRecordsIntoState();
  return { restored, skipped };
}

export async function permanentlyDeleteFromTrash(hashes) {
  if (!hashes || !hashes.length) return;
  await deleteMany(STORES.TRASH, hashes);
}
