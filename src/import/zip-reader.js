/**
 * ZIP file sorting, filtering, and text decoding utilities
 */

export function sortZipFiles(files) {
  return [...files].sort((a, b) => {
    const ta = typeof a.lastModified === 'number' && a.lastModified > 0 ? a.lastModified : null;
    const tb = typeof b.lastModified === 'number' && b.lastModified > 0 ? b.lastModified : null;

    if (ta !== null && tb !== null && ta !== tb) {
      return ta - tb; // 古い順
    }
    if (ta !== null && tb === null) return -1;
    if (ta === null && tb !== null) return 1;
    return a.name.localeCompare(b.name, 'ja');
  });
}

export function isIgnoredZipEntry(entry) {
  if (!entry || entry.directory) return true;
  const path = entry.filename || '';
  const parts = path.split('/');
  const baseName = parts[parts.length - 1] || '';

  // Ignore macOS metadata folders & AppleDouble files
  if (parts.some((p) => p === '__MACOSX') || baseName.startsWith('._')) {
    return true;
  }

  const lower = baseName.toLowerCase();
  // Ignore nested ZIPs and non-JSON files
  if (lower.endsWith('.zip')) return true;
  if (!lower.endsWith('.json')) return true;

  return false;
}

export function decodeJsonBytes(bytes) {
  if (!bytes || bytes.length === 0) {
    throw new Error('空のファイルです');
  }

  // BOM check
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(3));
  }
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder('utf-16le', { fatal: true }).decode(bytes.subarray(2));
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder('utf-16be', { fatal: true }).decode(bytes.subarray(2));
  }

  // Try UTF-8 strict first
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    // Fallback encodings
    for (const enc of ['shift_jis', 'euc-jp']) {
      try {
        return new TextDecoder(enc, { fatal: true }).decode(bytes);
      } catch {
        // try next
      }
    }
    throw new Error('不正な文字コードです（UTF-8/Shift_JIS等でデコード不可）');
  }
}

export async function readZipEntriesSafe(blob) {
  const reader = new window.HoragaiZip.ZipReader(blob);
  const allEntries = await reader.getEntries();
  const jsonEntries = allEntries.filter((e) => !isIgnoredZipEntry(e));
  return { allEntriesCount: allEntries.length, jsonEntries, reader };
}
