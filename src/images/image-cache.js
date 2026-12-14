import { STORES } from '../database/schema.js';
import { getByKey, putItem, getAll, clearStore } from '../database/database.js';
import { checkStorageHeadroom } from '../database/storage.js';
import { showToast } from '../ui/toast.js';

const objectUrlCache = new Map();
let quotaWarned = false;

export async function getCachedImageObjectUrl(url) {
  if (!url) return null;
  if (objectUrlCache.has(url)) {
    return objectUrlCache.get(url);
  }
  const entry = await getByKey(STORES.IMAGE_CACHE, url);
  if (entry && entry.blob) {
    const objUrl = URL.createObjectURL(entry.blob);
    objectUrlCache.set(url, objUrl);
    return objUrl;
  }
  return null;
}

export async function fetchAndCacheImage(url) {
  const existing = await getCachedImageObjectUrl(url);
  if (existing) return { ok: true, src: existing, cached: true };

  if (!navigator.onLine) {
    return { ok: false, reason: 'offline' };
  }

  try {
    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();

    const headroom = await checkStorageHeadroom(blob.size);
    if (!headroom.ok) {
      if (!quotaWarned) {
        quotaWarned = true;
        showToast('端末の空き容量が不足しているため新しい画像の保存を中止しました');
      }
      const tempUrl = URL.createObjectURL(blob);
      return { ok: true, src: tempUrl, cached: false };
    }

    await putItem(STORES.IMAGE_CACHE, {
      url,
      blob,
      size: blob.size,
      createdAt: new Date().toISOString()
    });

    const objUrl = URL.createObjectURL(blob);
    objectUrlCache.set(url, objUrl);
    return { ok: true, src: objUrl, cached: true };
  } catch {
    // Fallback to direct <img> load if CORS blocks fetch while online
    return { ok: true, src: url, direct: true };
  }
}

export async function getImageCacheStats() {
  const items = await getAll(STORES.IMAGE_CACHE);
  let totalBytes = 0;
  for (const item of items) {
    totalBytes += item.size || (item.blob ? item.blob.size : 0);
  }
  return { count: items.length, totalBytes };
}

export async function clearImageCache() {
  for (const objUrl of objectUrlCache.values()) {
    URL.revokeObjectURL(objUrl);
  }
  objectUrlCache.clear();
  quotaWarned = false;
  await clearStore(STORES.IMAGE_CACHE);
}
