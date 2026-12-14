import { escHtml } from './icons.js';

export function showToast(message, duration = 2800) {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const el = document.createElement('div');
  el.className = 'toast fade-in-item';
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.remove();
  }, duration);
}

export function formatDateTime(iso) {
  if (!iso) return '日時不明';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '日時不明';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${y}/${m}/${day} ${hh}:${mm}`;
}

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function normalizeSearchText(str) {
  if (!str) return '';
  // NFKC converts full-width alphanumeric/symbols to half-width
  let s = String(str).normalize('NFKC').toLowerCase();
  // Convert katakana to hiragana
  s = s.replace(/[\u30a1-\u30f6]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60));
  return s;
}

export function highlightText(text, keywords) {
  const safe = escHtml(text);
  if (!keywords || !keywords.length || !text) return safe;
  // Simple case/kana-insensitive highlight by finding matches on normalized string
  const orig = String(text);
  const normOrig = normalizeSearchText(orig);
  const ranges = [];
  for (const kw of keywords) {
    if (!kw) continue;
    let idx = 0;
    while ((idx = normOrig.indexOf(kw, idx)) !== -1) {
      ranges.push([idx, idx + kw.length]);
      idx += kw.length;
    }
  }
  if (!ranges.length) return safe;
  ranges.sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const r of ranges) {
    if (!merged.length || merged[merged.length - 1][1] < r[0]) {
      merged.push(r);
    } else {
      merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], r[1]);
    }
  }
  let out = '';
  let pos = 0;
  for (const [s, e] of merged) {
    if (pos < s) out += escHtml(orig.slice(pos, s));
    out += `<mark class="search-hl">${escHtml(orig.slice(s, e))}</mark>`;
    pos = e;
  }
  if (pos < orig.length) out += escHtml(orig.slice(pos));
  return out;
}
