import { icon, escHtml } from './icons.js';

let currentModalOptions = null;

export function isModalLocked() {
  return Boolean(currentModalOptions && currentModalOptions.lockBackdrop);
}

export function isModalOpen() {
  const layer = document.getElementById('modal-layer');
  return Boolean(layer && layer.classList.contains('open'));
}

export function showModal({ title, bodyHtml, footerHtml = '', fullscreen = false, lockBackdrop = false, onMount = null, onClose = null }) {
  const layer = document.getElementById('modal-layer');
  if (!layer) return;

  currentModalOptions = { lockBackdrop, onClose };

  layer.innerHTML = `
    <div class="modal-dialog ${fullscreen ? 'fullscreen' : ''}" role="dialog" aria-modal="true">
      <div class="modal-header">
        <div class="modal-title">${escHtml(title)}</div>
        ${lockBackdrop ? '' : `<button type="button" class="icon-btn" data-modal-close aria-label="閉じる">${icon('close', 20)}</button>`}
      </div>
      <div class="modal-body">${bodyHtml}</div>
      ${footerHtml ? `<div class="modal-footer">${footerHtml}</div>` : ''}
    </div>
  `;

  layer.classList.add('open');
  layer.setAttribute('aria-hidden', 'false');

  const closeBtn = layer.querySelector('[data-modal-close]');
  if (closeBtn) {
    closeBtn.addEventListener('click', () => closeModal());
  }

  layer.onclick = (e) => {
    if (e.target === layer && !lockBackdrop) {
      closeModal();
    }
  };

  if (typeof onMount === 'function') {
    onMount(layer.querySelector('.modal-dialog'));
  }
}

export function closeModal(force = false) {
  if (!force && isModalLocked()) return;
  const layer = document.getElementById('modal-layer');
  if (!layer) return;
  const cb = currentModalOptions?.onClose;
  currentModalOptions = null;
  layer.classList.remove('open');
  layer.setAttribute('aria-hidden', 'true');
  layer.innerHTML = '';
  if (typeof cb === 'function') cb();
}

export function showConfirmModal({ title, messageHtml, confirmText = '実行', cancelText = 'キャンセル', danger = false }) {
  return new Promise((resolve) => {
    showModal({
      title,
      bodyHtml: `<div style="line-height:1.6">${messageHtml}</div>`,
      footerHtml: `
        <button type="button" class="btn" data-confirm-cancel>${escHtml(cancelText)}</button>
        <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-confirm-ok>${escHtml(confirmText)}</button>
      `,
      onMount: (dlg) => {
        dlg.querySelector('[data-confirm-cancel]').onclick = () => {
          closeModal(true);
          resolve(false);
        };
        dlg.querySelector('[data-confirm-ok]').onclick = () => {
          closeModal(true);
          resolve(true);
        };
      },
      onClose: () => resolve(false)
    });
  });
}

export function showBottomSheet({ title, bodyHtml, footerHtml = '', onMount = null }) {
  const layer = document.getElementById('bottom-sheet-layer');
  if (!layer) return;
  layer.innerHTML = `
    <div class="bottom-sheet" role="dialog" aria-modal="true">
      <div class="sheet-header">
        <div class="modal-title">${escHtml(title)}</div>
        <button type="button" class="icon-btn" data-sheet-close aria-label="閉じる">${icon('close', 20)}</button>
      </div>
      <div class="sheet-body">${bodyHtml}</div>
      ${footerHtml ? `<div class="sheet-footer">${footerHtml}</div>` : ''}
    </div>
  `;
  layer.classList.add('open');
  layer.setAttribute('aria-hidden', 'false');

  layer.querySelector('[data-sheet-close]').onclick = () => closeBottomSheet();
  layer.onclick = (e) => {
    if (e.target === layer) closeBottomSheet();
  };

  if (typeof onMount === 'function') {
    onMount(layer.querySelector('.bottom-sheet'));
  }
}

export function closeBottomSheet() {
  const layer = document.getElementById('bottom-sheet-layer');
  if (!layer) return;
  layer.classList.remove('open');
  layer.setAttribute('aria-hidden', 'true');
  setTimeout(() => {
    if (!layer.classList.contains('open')) layer.innerHTML = '';
  }, 260);
}
