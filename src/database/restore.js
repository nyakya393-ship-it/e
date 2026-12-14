import { STORES } from './schema.js';
import { getExistingHashSet, putMany, clearStore } from './database.js';
import { reloadRecordsIntoState, checkStorageHeadroom } from './storage.js';

export async function restoreFromBackupZip(file, mode = 'merge') {
  const reader = new window.HoragaiZip.ZipReader(file);
  const entries = await reader.getEntries();

  const manifestEntry = entries.find((e) => !e.directory && e.filename === 'manifest.json');
  if (!manifestEntry) {
    throw new Error('バックアップ形式ではありません（manifest.json が見つかりません）');
  }

  const decoder = new TextDecoder('utf-8', { fatal: true });
  const manifest = JSON.parse(decoder.decode(await manifestEntry.getBytes()));
  if (!manifest || manifest.app !== 'Horagai Bay Viewer') {
    throw new Error('Horagai Bay Viewer の有効なバックアップではありません');
  }

  const headroom = await checkStorageHeadroom(file.size * 2);
  if (!headroom.ok) {
    throw new Error('端末の空き容量が不足しているため復元を中止しました');
  }

  // Stage & verify all records in temporary arrays first
  const stagedBattles = [];
  const stagedSalmon = [];
  const stagedOriginals = [];

  for (const entry of entries) {
    if (entry.directory) continue;
    if (!entry.filename.endsWith('.json')) continue;
    if (entry.filename === 'manifest.json') continue;

    const text = decoder.decode(await entry.getBytes());
    const parsed = JSON.parse(text);

    if (entry.filename.startsWith('battles/')) {
      if (!parsed.hash || !parsed.raw) throw new Error(`不正なバトルデータ: ${entry.filename}`);
      stagedBattles.push(parsed);
    } else if (entry.filename.startsWith('salmon/')) {
      if (!parsed.hash || !parsed.raw) throw new Error(`不正なサーモンランデータ: ${entry.filename}`);
      stagedSalmon.push(parsed);
    } else if (entry.filename.startsWith('original/')) {
      if (!parsed.hash || typeof parsed.rawJson !== 'string') throw new Error(`不正な元JSONデータ: ${entry.filename}`);
      stagedOriginals.push(parsed);
    }
  }

  if (mode === 'replace') {
    // Verified completely; now atomically replace stores
    await clearStore(STORES.BATTLES);
    await clearStore(STORES.SALMON);
    await clearStore(STORES.ORIGINALS);
    await putMany(STORES.BATTLES, stagedBattles);
    await putMany(STORES.SALMON, stagedSalmon);
    await putMany(STORES.ORIGINALS, stagedOriginals);
    await reloadRecordsIntoState();
    return {
      mode: 'replace',
      addedBattles: stagedBattles.length,
      addedSalmon: stagedSalmon.length,
      skipped: 0
    };
  }

  // Merge mode: keep existing, skip duplicates
  const existingHashes = await getExistingHashSet();
  const newBattles = [];
  const newSalmon = [];
  const newOriginals = [];
  let skipped = 0;

  for (const b of stagedBattles) {
    if (existingHashes.has(b.hash)) skipped++;
    else {
      existingHashes.add(b.hash);
      newBattles.push(b);
    }
  }
  for (const s of stagedSalmon) {
    if (existingHashes.has(s.hash)) skipped++;
    else {
      existingHashes.add(s.hash);
      newSalmon.push(s);
    }
  }
  for (const o of stagedOriginals) {
    newOriginals.push(o);
  }

  await putMany(STORES.BATTLES, newBattles);
  await putMany(STORES.SALMON, newSalmon);
  await putMany(STORES.ORIGINALS, newOriginals);
  await reloadRecordsIntoState();

  return {
    mode: 'merge',
    addedBattles: newBattles.length,
    addedSalmon: newSalmon.length,
    skipped
  };
}
