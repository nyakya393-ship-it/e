import { fetchAndCacheImage } from './image-cache.js';
import { icon, escHtml } from '../ui/icons.js';
import { renderSpinner } from '../ui/loading.js';

export async function loadImageIntoElement(containerEl, url, alt = '', imgClass = '', showRetryText = false) {
  if (!containerEl || !url) return false;

  const attempt = async () => {
    containerEl.innerHTML = renderSpinner(16);
    const result = await fetchAndCacheImage(url);
    if (!result.ok) {
      renderFailed();
      return false;
    }

    return new Promise((resolve) => {
      const img = document.createElement('img');
      if (imgClass) img.className = imgClass;
      img.alt = alt;
      img.loading = 'lazy';
      img.onload = () => {
        containerEl.innerHTML = '';
        img.classList.add('fade-in-item');
        containerEl.appendChild(img);
        resolve(true);
      };
      img.onerror = () => {
        renderFailed();
        resolve(false);
      };
      img.src = result.src;
    });
  };

  function renderFailed() {
    containerEl.innerHTML = `
      <div class="async-img-error">
        ${icon('error', 16)}
        <button type="button" class="btn btn-sm" data-img-retry style="height:24px;padding:0 6px;font-size:11px;">
          ${icon('refresh', 12)} ${showRetryText ? '再試行' : ''}
        </button>
      </div>
    `;
    const btn = containerEl.querySelector('[data-img-retry]');
    if (btn) {
      btn.onclick = (e) => {
        e.stopPropagation();
        attempt();
      };
    }
  }

  return await attempt();
}

export function hydrateLazyImages(rootEl) {
  if (!rootEl) return;
  const targets = rootEl.querySelectorAll('[data-lazy-img]');
  targets.forEach((box) => {
    const url = box.dataset.lazyImg;
    const alt = box.dataset.alt || '';
    const cls = box.dataset.imgClass || '';
    if (url) {
      loadImageIntoElement(box, url, alt, cls, false);
    }
  });
}

export function lazyImgBox(url, alt = '', imgClass = '', style = '') {
  if (!url) return '';
  return `<div class="async-img-box" data-lazy-img="${escHtml(url)}" data-alt="${escHtml(alt)}" data-img-class="${escHtml(imgClass)}" style="${style}"></div>`;
}
