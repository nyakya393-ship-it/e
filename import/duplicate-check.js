/**
 * Canonical JSON serialization & SHA-256 hashing for duplicate detection
 * - Object key order is ignored
 * - Array order is preserved
 * - Values must match strictly
 */

export function canonicalizeJson(value) {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    const items = new Array(value.length);
    for (let i = 0; i < value.length; i++) {
      items[i] = canonicalizeJson(value[i]);
    }
    return '[' + items.join(',') + ']';
  }
  const keys = Object.keys(value).sort();
  const pairs = [];
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    const v = value[k];
    if (v === undefined) continue;
    pairs.push(JSON.stringify(k) + ':' + canonicalizeJson(v));
  }
  return '{' + pairs.join(',') + '}';
}

const textEncoder = new TextEncoder();

export async function computeJsonSha256(parsedObj) {
  const canonical = canonicalizeJson(parsedObj);
  const data = textEncoder.encode(canonical);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const bytes = new Uint8Array(hashBuffer);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}
