import { icon, escHtml } from '../ui/icons.js';
import { popSubscreen, pushSubscreen } from '../core/router.js';
import { getSettings, updateSettings } from '../core/settings.js';
import { showToast, formatBytes, formatDateTime, normalizeSearchText } from '../ui/toast.js';
import { showModal, closeModal, showConfirmModal } from '../ui/modal.js';
import { getTrashItems, getTrashUsage, restoreFromTrash, permanentlyDeleteFromTrash } from '../database/trash.js';
import { triggerBlobDownload } from '../database/backup.js';
import { renderBattleDetailSubscreen } from '../battle/battle-detail.js';
import { renderSalmonDetailSubscreen } from '../salmon/salmon-detail.js';

let trashCategory = 'all'; // 'all' | 'battle' | 'salmon'
let trashKeyword = '';
let selectionMode = false;
const selectedHashes = new Set();

function syntaxHighlightJson(jsonStr) {
  const escaped = escHtml(jsonStr);
  return escaped.replace(
    /(&quot;(?:\\.|[^&])*?&quot;(?=\s*:))|(&quot;(?:\\.|[^&])*?&quot;)|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g,
    (match, key, str, boolNull, num) => {
      if (key) return `<span class="json-key">${key}</span>`;
      if (str) return `<span class="json-str">${str}</span>`;
      if (boolNull) return `<span class="${boolNull === 'null' ? 'json-null' : 'json-bool'}">${boolNull}</span>`;
      if (num) return `<span class="json-num">${num}</span>`;
      return match;
    }
  );
}

function getFriendlyJsonFilename(item) {
  const rec = item.record;
  const datePart = rec.playedTime ? rec.playedTime.slice(0, 19).replace(/[:T]/g, '-') : 'unknown';
  const label = item.category === 'battle' ? `${rec.modeLabel}_${rec.stageName}` : `${rec.kindLabel}_${rec.stageName}`;
  return `${datePart}_${label}.json`.replace(/[\\/:*?"<>|]/g, '_');
}

export async function renderTrashSubscreen(container) {
  const [allItems, usage] = await Promise.all([getTrashItems(), getTrashUsage()]);

  const kwList = normalizeSearchText(trashKeyword).split(/\s+/).filter(Boolean);
  const filtered = allItems.filter((item) => {
    if (trashCategory !== 'all' && item.category !== trashCategory) return false;
    if (kwList.length > 0) {
      const hay = normalizeSearchText([
        item.record.searchText,
        item.deletedAt,
        item.record.playedTime,
        item.record.stageName,
        item.record.modeLabel,
        item.record.kindLabel,
        item.record.judgement,
        item.record.resultLabel,
        item.original?.filename
      ].filter(Boolean).join(' '));
      for (const kw of kwList) {
        if (!hay.includes(kw)) return false;
      }
    }
    return true;
  });

  const limitMb = Math.round(usage.limitBytes / (1024 * 1024));
  const warnHtml = usage.ratio >= 1
    ? `<div class="banner-danger">${icon('error', 18)} <span>ゴミ箱使用量が100%に達しています。新規のゴミ箱移動は禁止されています。</span></div>`
    : usage.percent >= 90
      ? `<div class="banner-danger">${icon('error', 18)} <span>ゴミ箱使用量が ${usage.percent}% (90%以上) に達しています。</span></div>`
      : usage.percent >= 80
        ? `<div class="banner-warn">${icon('error', 18)} <span>ゴミ箱使用量が ${usage.percent}% (80%以上) に達しています。</span></div>`
        : '';

  container.innerHTML = `
    <div class="subscreen-header">
      <button type="button" class="icon-btn" id="tr-back" aria-label="戻る">${icon('back', 22)}</button>
      <div style="font-weight:800;font-size:15px;flex:1;">ゴミ箱 (${allItems.length})</div>
      <button type="button" class="btn btn-sm" id="tr-limit-btn">上限設定</button>
    </div>
    <div class="subscreen-body">
      <div class="subscreen-inner" style="display:flex;flex-direction:column;gap:10px;">
        ${warnHtml}

        <div class="card" style="padding:10px 12px;">
          <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:700;margin-bottom:5px;">
            <span>ゴミ箱使用量: ${formatBytes(usage.usedBytes)} / ${formatBytes(usage.limitBytes)}</span>
            <span>${usage.percent}%</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width:${usage.percent}%;background:${usage.percent >= 90 ? 'var(--danger)' : usage.percent >= 80 ? 'var(--warn)' : 'var(--accent)'};"></div>
          </div>
        </div>

        <div class="search-row">
          <div class="search-box">
            ${icon('search', 18)}
            <input type="search" id="tr-search" value="${escHtml(trashKeyword)}" placeholder="削除日時・記録日時・プレイヤー・ブキ・ステージで検索">
          </div>
        </div>

        <div class="toolbar-actions">
          <div class="chip-group">
            <button type="button" class="chip ${trashCategory === 'all' ? 'active' : ''}" data-tr-cat="all">すべて</button>
            <button type="button" class="chip ${trashCategory === 'battle' ? 'active' : ''}" data-tr-cat="battle">バトル</button>
            <button type="button" class="chip ${trashCategory === 'salmon' ? 'active' : ''}" data-tr-cat="salmon">サーモンラン</button>
          </div>
          <div style="display:flex;gap:6px;">
            <button type="button" class="btn btn-sm ${selectionMode ? 'btn-primary' : ''}" id="tr-select-toggle">
              ${selectionMode ? '選択終了' : '複数選択'}
            </button>
          </div>
        </div>

        ${selectionMode ? `
          <div class="card" style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;padding:9px 12px;">
            <span style="font-size:12px;font-weight:700;">選択中: ${selectedHashes.size} 件</span>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="btn btn-sm" id="tr-sel-all">全選択</button>
              <button type="button" class="btn btn-sm" id="tr-sel-none">選択解除</button>
              <button type="button" class="btn btn-sm" id="tr-bulk-zip" ${selectedHashes.size ? '' : 'disabled'}>${icon('download', 14)} JSON ZIP</button>
              <button type="button" class="btn btn-sm btn-primary" id="tr-bulk-restore" ${selectedHashes.size ? '' : 'disabled'}>${icon('restore', 14)} 復元</button>
              <button type="button" class="btn btn-sm btn-danger" id="tr-bulk-delete" ${selectedHashes.size ? '' : 'disabled'}>${icon('trash', 14)} 完全削除</button>
            </div>
          </div>
        ` : ''}

        ${filtered.length === 0 ? `
          <div class="empty-state card">ゴミ箱は空です</div>
        ` : `
          <div class="record-list">
            ${filtered.map((item) => {
              const rec = item.record;
              const isChecked = selectedHashes.has(item.hash);
              const title = item.category === 'battle'
                ? `${rec.modeLabel} · ${rec.ruleName}`
                : `${rec.kindLabel} · ${rec.stageName}`;
              const sub = item.category === 'battle' ? `${rec.stageName} · ${rec.judgement}` : `${rec.resultLabel} · 危険度${rec.dangerPercent ?? '-'}%`;

              return `
                <div class="card card-interactive" data-tr-hash="${escHtml(item.hash)}" style="display:flex;align-items:center;gap:10px;">
                  ${selectionMode ? `<input type="checkbox" data-tr-cb="${escHtml(item.hash)}" ${isChecked ? 'checked' : ''} style="width:18px;height:18px;">` : ''}
                  <div style="flex:1;min-width:0;">
                    <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--text-muted);gap:6px;">
                      <span>記録: ${escHtml(formatDateTime(rec.playedTime))}</span>
                      <span>削除: ${escHtml(formatDateTime(item.deletedAt))}</span>
                    </div>
                    <div style="font-weight:800;font-size:14px;margin-top:2px;">${escHtml(title)}</div>
                    <div style="font-size:12px;color:var(--text-secondary);">${escHtml(sub)}</div>
                  </div>
                  ${!selectionMode ? `
                    <button type="button" class="icon-btn" data-tr-json="${escHtml(item.hash)}" title="JSON閲覧" aria-label="JSON閲覧">
                      ${icon('code', 18)}
                    </button>
                  ` : ''}
                </div>
              `;
            }).join('')}
          </div>
        `}
      </div>
    </div>
  `;

  container.querySelector('#tr-back').onclick = () => {
    selectionMode = false;
    selectedHashes.clear();
    popSubscreen();
  };

  container.querySelector('#tr-limit-btn').onclick = () => {
    showTrashLimitModal(limitMb, () => renderTrashSubscreen(container));
  };

  const searchInp = container.querySelector('#tr-search');
  let timer = null;
  searchInp.oninput = (e) => {
    const val = e.target.value;
    clearTimeout(timer);
    timer = setTimeout(() => {
      trashKeyword = val;
      renderTrashSubscreen(container);
      const next = container.querySelector('#tr-search');
      if (next) {
        next.focus();
        next.setSelectionRange(val.length, val.length);
      }
    }, 300);
  };

  container.querySelectorAll('[data-tr-cat]').forEach((btn) => {
    btn.onclick = () => {
      trashCategory = btn.dataset.trCat;
      renderTrashSubscreen(container);
    };
  });

  container.querySelector('#tr-select-toggle').onclick = () => {
    selectionMode = !selectionMode;
    if (!selectionMode) selectedHashes.clear();
    renderTrashSubscreen(container);
  };

  if (selectionMode) {
    container.querySelector('#tr-sel-all').onclick = () => {
      filtered.forEach((it) => selectedHashes.add(it.hash));
      renderTrashSubscreen(container);
    };
    container.querySelector('#tr-sel-none').onclick = () => {
      selectedHashes.clear();
      renderTrashSubscreen(container);
    };
    container.querySelector('#tr-bulk-restore').onclick = async () => {
      const count = selectedHashes.size;
      const ok = await showConfirmModal({
        title: '一括復元の確認',
        messageHtml: `選択した <strong>${count} 件</strong> を元のカテゴリへ復元しますか？`,
        confirmText: '復元する'
      });
      if (!ok) return;
      const res = await restoreFromTrash(Array.from(selectedHashes));
      selectedHashes.clear();
      selectionMode = false;
      showToast(`復元完了: ${res.restored} 件 (重複スキップ ${res.skipped} 件)`);
      renderTrashSubscreen(container);
    };
    container.querySelector('#tr-bulk-delete').onclick = async () => {
      const count = selectedHashes.size;
      const ok = await showConfirmModal({
        title: '一括完全削除の確認',
        messageHtml: `選択した <strong>${count} 件</strong> を完全に削除しますか？この操作は取り消せません。`,
        confirmText: '完全削除',
        danger: true
      });
      if (!ok) return;
      await permanentlyDeleteFromTrash(Array.from(selectedHashes));
      selectedHashes.clear();
      selectionMode = false;
      showToast(`${count} 件を完全削除しました`);
      renderTrashSubscreen(container);
    };
    container.querySelector('#tr-bulk-zip').onclick = () => {
      const chosen = filtered.filter((it) => selectedHashes.has(it.hash));
      if (!chosen.length) return;
      showJsonDownloadNamingModal(chosen);
    };
  }

  // Card interactions (tap, checkbox, long-press for selection mode, JSON button)
  container.querySelectorAll('[data-tr-hash]').forEach((card) => {
    const hash = card.dataset.trHash;
    const item = filtered.find((it) => it.hash === hash);
    if (!item) return;

    let pressTimer = null;
    card.addEventListener('pointerdown', (e) => {
      if (selectionMode || e.target.closest('[data-tr-json]')) return;
      pressTimer = setTimeout(() => {
        selectionMode = true;
        selectedHashes.add(hash);
        renderTrashSubscreen(container);
      }, 500);
    });
    const cancelPress = () => clearTimeout(pressTimer);
    card.addEventListener('pointerup', cancelPress);
    card.addEventListener('pointercancel', cancelPress);
    card.addEventListener('pointermove', cancelPress);

    card.onclick = (e) => {
      if (e.target.closest('[data-tr-json]')) return;
      if (selectionMode) {
        if (selectedHashes.has(hash)) selectedHashes.delete(hash);
        else selectedHashes.add(hash);
        renderTrashSubscreen(container);
        return;
      }
      openTrashDetailModal(item, container);
    };
  });

  container.querySelectorAll('[data-tr-json]').forEach((btn) => {
    btn.onclick = (e) => {
      e.stopPropagation();
      const item = filtered.find((it) => it.hash === btn.dataset.trJson);
      if (item) openJsonViewerModal(item);
    };
  });
}

function openTrashDetailModal(item, parentContainer) {
  showModal({
    title: 'ゴミ箱アイテム詳細',
    bodyHtml: `
      <div style="display:flex;flex-direction:column;gap:8px;font-size:13px;">
        <div><strong>種別:</strong> ${item.category === 'battle' ? 'バトル' : 'サーモンラン'}</div>
        <div><strong>元の記録日時:</strong> ${escHtml(formatDateTime(item.record.playedTime))}</div>
        <div><strong>削除日時:</strong> ${escHtml(formatDateTime(item.deletedAt))}</div>
        <div><strong>サイズ:</strong> ${formatBytes(item.byteSize || 0)}</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px;">
          <button type="button" class="btn btn-sm" id="td-open-record">元の詳細画面を見る</button>
          <button type="button" class="btn btn-sm" id="td-open-json">${icon('code', 14)} JSON閲覧</button>
        </div>
      </div>
    `,
    footerHtml: `
      <button type="button" class="btn btn-danger" id="td-perm-del">完全削除</button>
      <button type="button" class="btn btn-primary" id="td-restore">復元</button>
    `,
    onMount: (dlg) => {
      dlg.querySelector('#td-open-record').onclick = () => {
        closeModal();
        pushSubscreen({
          id: 'trash-record-preview',
          render: (el) => {
            if (item.category === 'battle') renderBattleDetailSubscreen(el, [item.record], 0);
            else renderSalmonDetailSubscreen(el, [item.record], 0);
          }
        });
      };
      dlg.querySelector('#td-open-json').onclick = () => {
        closeModal();
        openJsonViewerModal(item);
      };
      dlg.querySelector('#td-restore').onclick = async () => {
        closeModal();
        const res = await restoreFromTrash([item.hash]);
        showToast(res.restored ? '記録を復元しました' : '同一記録が既に存在するためスキップしました');
        renderTrashSubscreen(parentContainer);
      };
      dlg.querySelector('#td-perm-del').onclick = async () => {
        closeModal();
        const ok = await showConfirmModal({
          title: '完全削除の確認',
          messageHtml: 'この記録を完全に削除しますか？取り消せません。',
          confirmText: '完全削除',
          danger: true
        });
        if (!ok) return;
        await permanentlyDeleteFromTrash([item.hash]);
        showToast('完全削除しました');
        renderTrashSubscreen(parentContainer);
      };
    }
  });
}

function openJsonViewerModal(item) {
  let rawStr = item.original?.rawJson || '';
  if (!rawStr) {
    rawStr = JSON.stringify(item.record.raw, null, 2);
  } else {
    try {
      rawStr = JSON.stringify(JSON.parse(rawStr), null, 2);
    } catch {
      // keep raw
    }
  }

  let fontSize = 'md'; // 'sm' | 'md' | 'lg' (initial: md)
  let zoomScale = 100;
  let isFullscreen = false;

  const renderViewer = () => {
    const fname = item.original?.filename || getFriendlyJsonFilename(item);
    const sizeText = formatBytes(new Blob([rawStr]).size);
    const relLabel = item.category === 'battle'
      ? `${item.record.modeLabel} (${item.record.stageName})`
      : `${item.record.kindLabel} (${item.record.stageName})`;

    showModal({
      title: `JSON閲覧 · ${fname}`,
      fullscreen: isFullscreen,
      bodyHtml: `
        <div style="display:flex;flex-direction:column;gap:8px;height:100%;">
          <div style="font-size:12px;color:var(--text-secondary);display:flex;flex-wrap:wrap;gap:10px;">
            <span>ファイル名: <strong>${escHtml(fname)}</strong></span>
            <span>サイズ: ${sizeText}</span>
            <span>関連記録: ${escHtml(relLabel)}</span>
            <span>読み取り専用</span>
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <button type="button" class="btn btn-sm" id="jv-sz-sm">小</button>
            <button type="button" class="btn btn-sm" id="jv-sz-md">中</button>
            <button type="button" class="btn btn-sm" id="jv-sz-lg">大</button>
            <button type="button" class="btn btn-sm" id="jv-zoom-out" aria-label="縮小">${icon('zoomOut', 15)}</button>
            <span style="font-size:12px;font-weight:700;" id="jv-zoom-val">${zoomScale}%</span>
            <button type="button" class="btn btn-sm" id="jv-zoom-in" aria-label="拡大">${icon('zoomIn', 15)}</button>
            <button type="button" class="btn btn-sm" id="jv-copy">${icon('copy', 14)} コピー</button>
            <button type="button" class="btn btn-sm" id="jv-dl">${icon('download', 14)} 保存</button>
            <button type="button" class="btn btn-sm" id="jv-fs">${icon('fullscreen', 14)} ${isFullscreen ? '通常' : '全画面'}</button>
          </div>
          <pre id="jv-pre" class="json-viewer-pre size-${fontSize}" style="flex:1;max-height:${isFullscreen ? 'none' : '50dvh'};zoom:${zoomScale / 100};">${syntaxHighlightJson(rawStr)}</pre>
        </div>
      `,
      onMount: (dlg) => {
        const pre = dlg.querySelector('#jv-pre');
        const setSize = (s) => {
          fontSize = s;
          pre.className = `json-viewer-pre size-${fontSize}`;
        };
        dlg.querySelector('#jv-sz-sm').onclick = () => setSize('sm');
        dlg.querySelector('#jv-sz-md').onclick = () => setSize('md');
        dlg.querySelector('#jv-sz-lg').onclick = () => setSize('lg');

        dlg.querySelector('#jv-zoom-out').onclick = () => {
          zoomScale = Math.max(60, zoomScale - 15);
          pre.style.zoom = zoomScale / 100;
          dlg.querySelector('#jv-zoom-val').textContent = `${zoomScale}%`;
        };
        dlg.querySelector('#jv-zoom-in').onclick = () => {
          zoomScale = Math.min(200, zoomScale + 15);
          pre.style.zoom = zoomScale / 100;
          dlg.querySelector('#jv-zoom-val').textContent = `${zoomScale}%`;
        };

        dlg.querySelector('#jv-copy').onclick = async () => {
          try {
            await navigator.clipboard.writeText(rawStr);
            showToast('JSONをコピーしました');
          } catch {
            showToast('コピーに失敗しました');
          }
        };

        dlg.querySelector('#jv-dl').onclick = () => {
          showJsonDownloadNamingModal([item]);
        };

        dlg.querySelector('#jv-fs').onclick = () => {
          isFullscreen = !isFullscreen;
          renderViewer();
        };
      }
    });
  };

  renderViewer();
}

function showJsonDownloadNamingModal(items) {
  const isMulti = items.length > 1;
  showModal({
    title: isMulti ? 'JSON ZIPダウンロード' : 'JSONダウンロード',
    bodyHtml: `
      <div style="font-size:13px;line-height:1.6;">
        ${items.length} 件のJSONを保存します（ダウンロードしてもゴミ箱から削除されません）。<br>
        ファイル名の形式を選択してください。
      </div>
    `,
    footerHtml: `
      <button type="button" class="btn" id="jdl-orig">元のファイル名</button>
      <button type="button" class="btn btn-primary" id="jdl-friendly">分かりやすい名前</button>
    `,
    onMount: (dlg) => {
      const execDownload = async (useFriendly) => {
        closeModal();
        if (!isMulti) {
          const it = items[0];
          const text = it.original?.rawJson || JSON.stringify(it.record.raw, null, 2);
          const name = useFriendly ? getFriendlyJsonFilename(it) : (it.original?.filename || `${it.hash}.json`);
          triggerBlobDownload(new Blob([text], { type: 'application/json' }), name);
          showToast(`保存しました: ${name}`);
          return;
        }
        const writer = new window.HoragaiZip.ZipWriter();
        const usedNames = new Set();
        for (const it of items) {
          const text = it.original?.rawJson || JSON.stringify(it.record.raw, null, 2);
          let name = useFriendly ? getFriendlyJsonFilename(it) : (it.original?.filename || `${it.hash}.json`);
          if (usedNames.has(name)) {
            name = `${it.hash.slice(0, 8)}_${name}`;
          }
          usedNames.add(name);
          await writer.add(name, text);
        }
        const blob = await writer.close();
        triggerBlobDownload(blob, `horagai-trash-json-${new Date().toISOString().slice(0, 10)}.zip`);
        showToast('ZIPで保存しました');
      };

      dlg.querySelector('#jdl-orig').onclick = () => execDownload(false);
      dlg.querySelector('#jdl-friendly').onclick = () => execDownload(true);
    }
  });
}

function showTrashLimitModal(currentMb, onSaved) {
  let unit = currentMb >= 1024 && currentMb % 1024 === 0 ? 'GB' : 'MB';
  let val = unit === 'GB' ? currentMb / 1024 : currentMb;

  showModal({
    title: 'ゴミ箱の容量上限設定',
    bodyHtml: `
      <div style="display:flex;gap:8px;align-items:center;">
        <input type="number" id="tl-val" class="btn" value="${val}" min="10" style="flex:1;text-align:left;">
        <select id="tl-unit" class="btn">
          <option value="MB" ${unit === 'MB' ? 'selected' : ''}>MB</option>
          <option value="GB" ${unit === 'GB' ? 'selected' : ''}>GB</option>
        </select>
      </div>
    `,
    footerHtml: `
      <button type="button" class="btn" id="tl-cancel">キャンセル</button>
      <button type="button" class="btn btn-primary" id="tl-save">保存</button>
    `,
    onMount: (dlg) => {
      dlg.querySelector('#tl-cancel').onclick = () => closeModal();
      dlg.querySelector('#tl-save').onclick = () => {
        const n = Number(dlg.querySelector('#tl-val').value);
        const u = dlg.querySelector('#tl-unit').value;
        if (!Number.isFinite(n) || n <= 0) return showToast('正しい数値を入力してください');
        const bytes = u === 'GB' ? n * 1024 * 1024 * 1024 : n * 1024 * 1024;
        updateSettings({ trashLimitBytes: Math.round(bytes) });
        closeModal();
        showToast('ゴミ箱上限を更新しました');
        onSaved();
      };
    }
  });
}
