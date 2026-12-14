import { icon, escHtml } from './icons.js';
import { renderSpinner, renderWaitingIcon } from './loading.js';
import { fetchAndCacheImage } from '../images/image-cache.js';
import { registerPlayerPanelCloseHook } from '../core/router.js';

// Memory-only LRU cache shared between Battle and Salmon Run
const MAX_MEMORY_CACHE_ENTRIES = 120;
const playerMemoryCache = new Map(); // cacheKey -> { lastUsed, data, images: Map<url, {status, src}> }

// Concurrency queue: max 2 players simultaneously
const MAX_CONCURRENT_PLAYERS = 2;
const activeTasks = new Map(); // cacheKey -> taskState
const waitingQueue = []; // array of cacheKey (newest prioritized)
let currentOpenKey = null;

function getCacheEntry(cacheKey) {
  if (playerMemoryCache.has(cacheKey)) {
    const entry = playerMemoryCache.get(cacheKey);
    entry.lastUsed = Date.now();
    // Refresh LRU order
    playerMemoryCache.delete(cacheKey);
    playerMemoryCache.set(cacheKey, entry);
    return entry;
  }
  return null;
}

function setCacheEntry(cacheKey, entry) {
  if (playerMemoryCache.size >= MAX_MEMORY_CACHE_ENTRIES && !playerMemoryCache.has(cacheKey)) {
    // Evict oldest (first key in Map) silently
    const oldestKey = playerMemoryCache.keys().next().value;
    if (oldestKey) playerMemoryCache.delete(oldestKey);
  }
  entry.lastUsed = Date.now();
  playerMemoryCache.set(cacheKey, entry);
}

export function clearPlayerMemoryCache() {
  playerMemoryCache.clear();
}

export function openPlayerPanel({ cacheKey, title, imageUrls, renderContent }) {
  const layer = document.getElementById('player-panel-layer');
  if (!layer) return;

  currentOpenKey = cacheKey;
  let entry = getCacheEntry(cacheKey);
  if (!entry) {
    const imgMap = new Map();
    for (const url of imageUrls) {
      if (url && !imgMap.has(url)) {
        imgMap.set(url, { status: 'waiting', src: '' });
      }
    }
    entry = { lastUsed: Date.now(), images: imgMap };
    setCacheEntry(cacheKey, entry);
  } else {
    // Ensure any newly referenced URLs exist
    for (const url of imageUrls) {
      if (url && !entry.images.has(url)) {
        entry.images.set(url, { status: 'waiting', src: '' });
      }
    }
  }

  layer.innerHTML = `
    <div class="player-panel" role="dialog" aria-modal="true">
      <div class="subscreen-header">
        <button type="button" class="icon-btn" id="player-panel-close" aria-label="閉じる">${icon('close', 22)}</button>
        <div style="font-weight:800;font-size:15px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;">${escHtml(title)}</div>
      </div>
      <div class="player-detail-body" id="player-panel-body">
        <div class="player-detail-inner" id="player-panel-inner"></div>
      </div>
    </div>
  `;

  const inner = layer.querySelector('#player-panel-inner');
  inner.innerHTML = renderContent(entry);
  bindRetryButtons(inner, entry);

  layer.classList.add('open');
  layer.setAttribute('aria-hidden', 'false');

  // Background tap MUST NOT close player panel (Spec 1-5 & 6-2)
  layer.onclick = (e) => {
    e.stopPropagation();
  };

  layer.querySelector('#player-panel-close').onclick = () => closePlayerPanel();
  attachVerticalSwipeClose(layer.querySelector('.player-panel'), layer.querySelector('#player-panel-body'));

  enqueuePlayerLoad(cacheKey, entry);
}

export function closePlayerPanel() {
  const layer = document.getElementById('player-panel-layer');
  if (!layer || !layer.classList.contains('open')) return;

  const closedKey = currentOpenKey;
  currentOpenKey = null;

  // Spec 6-2: 待機中の項目を閉じたら待機解除。読み込み開始済みなら閉じても継続
  if (closedKey) {
    const idx = waitingQueue.indexOf(closedKey);
    if (idx !== -1) waitingQueue.splice(idx, 1);
  }

  layer.classList.remove('open');
  layer.setAttribute('aria-hidden', 'true');
  setTimeout(() => {
    if (!layer.classList.contains('open')) layer.innerHTML = '';
  }, 260);
}

registerPlayerPanelCloseHook(closePlayerPanel);

function enqueuePlayerLoad(cacheKey, entry) {
  const hasWaiting = Array.from(entry.images.values()).some((v) => v.status === 'waiting');
  if (!hasWaiting) return;

  // Prevent duplicate load for same player
  if (activeTasks.has(cacheKey)) return;

  const existingIdx = waitingQueue.indexOf(cacheKey);
  if (existingIdx !== -1) waitingQueue.splice(existingIdx, 1);
  // Prioritize newly opened player at front
  waitingQueue.unshift(cacheKey);

  processQueue();
}

function processQueue() {
  while (activeTasks.size < MAX_CONCURRENT_PLAYERS && waitingQueue.length > 0) {
    const key = waitingQueue.shift();
    const entry = playerMemoryCache.get(key);
    if (!entry) continue;
    runPlayerImageTask(key, entry);
  }
}

async function runPlayerImageTask(cacheKey, entry) {
  activeTasks.set(cacheKey, true);
  try {
    const urls = Array.from(entry.images.keys());
    for (const url of urls) {
      const state = entry.images.get(url);
      if (!state || state.status === 'loaded' || state.status === 'error') continue;

      state.status = 'loading';
      refreshSlotIfVisible(cacheKey, url, state);

      const ok = await loadSingleUrl(url, state);
      state.status = ok ? 'loaded' : 'error';
      refreshSlotIfVisible(cacheKey, url, state);
    }
  } finally {
    activeTasks.delete(cacheKey);
    processQueue();
  }
}

async function loadSingleUrl(url, state) {
  const res = await fetchAndCacheImage(url);
  if (!res.ok) return false;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      state.src = res.src;
      resolve(true);
    };
    img.onerror = () => resolve(false);
    img.src = res.src;
  });
}

function refreshSlotIfVisible(cacheKey, url, state) {
  if (currentOpenKey !== cacheKey) return;
  const inner = document.getElementById('player-panel-inner');
  if (!inner) return;
  const slots = inner.querySelectorAll('[data-pimg-url]');
  slots.forEach((slot) => {
    if (slot.dataset.pimgUrl === url) {
      slot.innerHTML = renderImageSlotInner(state, slot.dataset.pimgAlt || '', slot.dataset.pimgClass || '');
      if (state.status === 'loaded') {
        const img = slot.querySelector('img');
        if (img) img.classList.add('fade-in-item');
      }
      bindRetryButtons(slot, playerMemoryCache.get(cacheKey));
    }
  });
}

function bindRetryButtons(root, entry) {
  if (!root || !entry) return;
  root.querySelectorAll('[data-pimg-retry]').forEach((btn) => {
    btn.onclick = async (e) => {
      e.stopPropagation();
      const slot = btn.closest('[data-pimg-url]');
      if (!slot) return;
      const url = slot.dataset.pimgUrl;
      const state = entry.images.get(url);
      if (!state) return;

      btn.disabled = true;
      btn.innerHTML = renderSpinner(12);
      state.status = 'loading';
      const ok = await loadSingleUrl(url, state);
      state.status = ok ? 'loaded' : 'error';
      slot.innerHTML = renderImageSlotInner(state, slot.dataset.pimgAlt || '', slot.dataset.pimgClass || '');
      if (state.status === 'loaded') {
        const img = slot.querySelector('img');
        if (img) img.classList.add('fade-in-item');
      }
      bindRetryButtons(slot, entry);
    };
  });
}

export function renderImageSlotInner(state, alt = '', imgClass = '') {
  if (!state || state.status === 'waiting') {
    return renderWaitingIcon(16);
  }
  if (state.status === 'loading') {
    return renderSpinner(16);
  }
  if (state.status === 'loaded' && state.src) {
    return `<img src="${escHtml(state.src)}" alt="${escHtml(alt)}" class="${escHtml(imgClass)}">`;
  }
  return `<button type="button" class="btn btn-sm" data-pimg-retry style="height:24px;padding:0 6px;font-size:11px;">${icon('error', 13)} 再試行</button>`;
}

export function playerImgSlot(entry, url, alt = '', imgClass = '', boxStyle = '') {
  if (!url) return '';
  const state = entry.images.get(url) || { status: 'waiting', src: '' };
  return `<div class="async-img-box" data-pimg-url="${escHtml(url)}" data-pimg-alt="${escHtml(alt)}" data-pimg-class="${escHtml(imgClass)}" style="${boxStyle}">${renderImageSlotInner(state, alt, imgClass)}</div>`;
}

function attachVerticalSwipeClose(panelEl, bodyEl) {
  if (!panelEl || !bodyEl) return;
  let startY = 0;
  let tracking = false;

  panelEl.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) return;
    if (bodyEl.scrollTop <= 0) {
      startY = e.touches[0].clientY;
      tracking = true;
    }
  }, { passive: true });

  panelEl.addEventListener('touchend', (e) => {
    if (!tracking) return;
    tracking = false;
    const dy = e.changedTouches[0].clientY - startY;
    if (dy > 90 && bodyEl.scrollTop <= 0) {
      closePlayerPanel();
    }
  }, { passive: true });
}
