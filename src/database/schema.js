export const DB_NAME = 'HoragaiBayViewerDB';
export const DB_VERSION = 1;

export const STORES = {
  BATTLES: 'battles',
  SALMON: 'salmon',
  UNRECOGNIZED: 'unrecognized',
  ORIGINALS: 'originals',
  TRASH: 'trash',
  IMPORT_HISTORY: 'importHistory',
  IMPORT_TEMP: 'importTemp',
  IMAGE_CACHE: 'imageCache'
};

export function upgradeDatabase(db, oldVersion) {
  if (oldVersion < 1) {
    const battles = db.createObjectStore(STORES.BATTLES, { keyPath: 'hash' });
    battles.createIndex('playedTime', 'playedTime', { unique: false });
    battles.createIndex('batchId', 'batchId', { unique: false });

    const salmon = db.createObjectStore(STORES.SALMON, { keyPath: 'hash' });
    salmon.createIndex('playedTime', 'playedTime', { unique: false });
    salmon.createIndex('batchId', 'batchId', { unique: false });

    const unrec = db.createObjectStore(STORES.UNRECOGNIZED, { keyPath: 'hash' });
    unrec.createIndex('batchId', 'batchId', { unique: false });

    db.createObjectStore(STORES.ORIGINALS, { keyPath: 'hash' });

    const trash = db.createObjectStore(STORES.TRASH, { keyPath: 'hash' });
    trash.createIndex('deletedAt', 'deletedAt', { unique: false });
    trash.createIndex('category', 'category', { unique: false });

    db.createObjectStore(STORES.IMPORT_HISTORY, { keyPath: 'id' });
    db.createObjectStore(STORES.IMPORT_TEMP, { keyPath: 'id' });

    const imgCache = db.createObjectStore(STORES.IMAGE_CACHE, { keyPath: 'url' });
    imgCache.createIndex('createdAt', 'createdAt', { unique: false });
  }
}
