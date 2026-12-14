import { icon } from './icons.js';

export function renderSpinner(size = 18) {
  return `<span class="spinner" style="width:${size}px;height:${size}px" aria-label="読み込み中"></span>`;
}

export function renderWaitingIcon(size = 18) {
  return `<span title="待機中">${icon('clock', size)}</span>`;
}

export function renderErrorRetry(onRetryAttr = '') {
  return `<div class="async-img-error">${icon('error', 18)}<button type="button" class="btn btn-sm" ${onRetryAttr}>${icon('refresh', 14)} 再試行</button></div>`;
}
