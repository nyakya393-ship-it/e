import { STORES } from './schema.js';
import { getAll } from './database.js';

const BACKUP_SEQ_KEY = 'horagai_backup_seq_v1';

function buildBackupFilename() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const dateStr = `${y}-${m}-${d}`;

  let seq = 1;
  try {
    const saved = JSON.parse(localStorage.getItem(BACKUP_SEQ_KEY) || '{}');
    if (saved.date === dateStr) {
      seq = (saved.seq || 0) + 1;
    }
    localStorage.setItem(BACKUP_SEQ_KEY, JSON.stringify({ date: dateStr, seq }));
  } catch {
    seq = 1;
  }

  return seq === 1
    ? `HoragaiBackup_${dateStr}.zip`
    : `HoragaiBackup_${dateStr}_${seq}.zip`;
}

export async function getBackupSummary() {
  const [battles, salmon, originals] = await Promise.all([
    getAll(STORES.BATTLES),
    getAll(STORES.SALMON),
    getAll(STORES.ORIGINALS)
  ]);
  return {
    battleCount: battles.length,
    salmonCount: salmon.length,
    originalCount: originals.length
  };
}

export async function createBackupZip(onProgress = null) {
  const [battles, salmon, originals] = await Promise.all([
    getAll(STORES.BATTLES),
    getAll(STORES.SALMON),
    getAll(STORES.ORIGINALS)
  ]);

  const writer = new window.HoragaiZip.ZipWriter();
  const manifest = {
    app: 'Horagai Bay Viewer',
    version: 1,
    createdAt: new Date().toISOString(),
    counts: {
      battles: battles.length,
      salmon: salmon.length,
      originals: originals.length
    }
  };

  await writer.add('manifest.json', JSON.stringify(manifest, null, 2));

  const total = battles.length + salmon.length + originals.length;
  let done = 0;

  for (const b of battles) {
    await writer.add(`battles/${b.hash}.json`, JSON.stringify(b));
    done++;
    if (onProgress && done % 50 === 0) onProgress(done, total);
  }

  for (const s of salmon) {
    await writer.add(`salmon/${s.hash}.json`, JSON.stringify(s));
    done++;
    if (onProgress && done % 50 === 0) onProgress(done, total);
  }

  for (const o of originals) {
    const name = `${o.hash}.json`;
    await writer.add(`original/${name}`, JSON.stringify({
      hash: o.hash,
      filename: o.filename,
      relativePath: o.relativePath,
      duplicatePaths: o.duplicatePaths || [],
      rawJson: o.rawJson
    }));
    done++;
    if (onProgress && done % 50 === 0) onProgress(done, total);
  }

  const blob = await writer.close();
  const filename = buildBackupFilename();

  return {
    blob,
    filename,
    counts: manifest.counts
  };
}

export function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
