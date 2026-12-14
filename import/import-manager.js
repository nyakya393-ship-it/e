import { STORES } from '../database/schema.js';
import { getExistingHashSet, putMany, putItem, getAll } from '../database/database.js';
import { reloadRecordsIntoState, checkStorageHeadroom } from '../database/storage.js';
import { sortZipFiles, readZipEntriesSafe, decodeJsonBytes } from './zip-reader.js';
import { computeJsonSha256 } from './duplicate-check.js';
import { classifyAndParseJson } from './json-parser.js';
import {
  saveImportTempSession,
  getPendingImportSession,
  clearPendingImportSession
} from './import-resume.js';
import { showModal, closeModal } from '../ui/modal.js';
import { showToast, formatBytes, formatDateTime } from '../ui/toast.js';
import { icon, escHtml } from '../ui/icons.js';
import { emitStateEvent } from '../core/state.js';

let activeJob = null;
let isPanelMinimized = false;

export function isImportRunning() {
  return Boolean(activeJob && activeJob.running);
}

export function openZipPicker() {
  if (isImportRunning()) {
    showToast('現在インポート処理を実行中です');
    isPanelMinimized = false;
    renderFloatingPanel();
    return;
  }
  const input = document.getElementById('zip-file-input');
  if (!input) return;
  input.value = '';
  input.click();
}

export function initZipInputListener() {
  const input = document.getElementById('zip-file-input');
  if (!input) return;
  input.addEventListener('change', (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    showPreImportConfirmation(files);
  });
}

function showPreImportConfirmation(rawFiles) {
  const sorted = sortZipFiles(rawFiles);
  const selectedFlags = sorted.map(() => true);

  const renderList = (dlg) => {
    const listEl = dlg.querySelector('#pre-import-list');
    const countEl = dlg.querySelector('#pre-import-selected-count');
    const startBtn = dlg.querySelector('#pre-import-start');
    const selectedCount = selectedFlags.filter(Boolean).length;

    countEl.textContent = `選択中: ${selectedCount} / ${sorted.length} ファイル`;
    startBtn.disabled = selectedCount === 0;

    listEl.innerHTML = sorted.map((f, idx) => `
      <label class="card" style="display:flex;align-items:center;gap:10px;cursor:pointer;padding:9px 12px;">
        <input type="checkbox" data-zip-idx="${idx}" ${selectedFlags[idx] ? 'checked' : ''}>
        <div style="min-width:0;flex:1;">
          <div style="font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escHtml(f.name)}</div>
          <div style="font-size:11px;color:var(--text-muted);">${formatBytes(f.size)} · 更新日時: ${f.lastModified ? formatDateTime(new Date(f.lastModified).toISOString()) : '不明'}</div>
        </div>
      </label>
    `).join('');

    listEl.querySelectorAll('input[data-zip-idx]').forEach((cb) => {
      cb.onchange = () => {
        selectedFlags[Number(cb.dataset.zipIdx)] = cb.checked;
        renderList(dlg);
      };
    });
  };

  showModal({
    title: 'ZIPインポート確認',
    bodyHtml: `
      <div style="display:flex;flex-direction:column;gap:10px;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <span id="pre-import-selected-count" style="font-size:13px;font-weight:700;"></span>
          <button type="button" class="btn btn-sm" id="pre-import-clear-all">全解除</button>
        </div>
        <div style="font-size:12px;color:var(--text-muted);">
          更新日時が古い順（同じ日時・不明時はファイル名順）で処理します。確認画面を開いた後はZIPを追加できません。
        </div>
        <div id="pre-import-list" style="display:flex;flex-direction:column;gap:6px;max-height:46dvh;overflow-y:auto;"></div>
      </div>
    `,
    footerHtml: `
      <button type="button" class="btn" id="pre-import-cancel">キャンセル</button>
      <button type="button" class="btn btn-primary" id="pre-import-start">開始</button>
    `,
    onMount: (dlg) => {
      renderList(dlg);
      dlg.querySelector('#pre-import-clear-all').onclick = () => {
        for (let i = 0; i < selectedFlags.length; i++) selectedFlags[i] = false;
        renderList(dlg);
      };
      dlg.querySelector('#pre-import-cancel').onclick = () => closeModal();
      dlg.querySelector('#pre-import-start').onclick = () => {
        const chosen = sorted.filter((_, idx) => selectedFlags[idx]);
        closeModal();
        if (chosen.length > 0) {
          startImportBatch(chosen);
        }
      };
    }
  });
}

export async function checkAndOfferResumeImport() {
  const pending = await getPendingImportSession();
  if (!pending || !pending.zips || !pending.zips.length) return;

  showModal({
    title: '中断されたインポートがあります',
    bodyHtml: `
      <div style="display:flex;flex-direction:column;gap:8px;line-height:1.6;">
        <p style="margin:0;">前回途中で終了したインポート処理が見つかりました。</p>
        <div class="card" style="font-size:12px;">
          <div>ZIP数: ${pending.zips.length} 件</div>
          <div>処理済みJSON: ${pending.processedCount || 0} / ${pending.totalJsonCount || '?'}</div>
          <div>保存日時: ${formatDateTime(pending.updatedAt)}</div>
        </div>
      </div>
    `,
    footerHtml: `
      <button type="button" class="btn" id="resume-discard">最初からやり直す（破棄）</button>
      <button type="button" class="btn btn-primary" id="resume-continue">再開する</button>
    `,
    onMount: (dlg) => {
      dlg.querySelector('#resume-discard').onclick = async () => {
        await clearPendingImportSession();
        closeModal();
        showToast('中断データを破棄しました');
      };
      dlg.querySelector('#resume-continue').onclick = () => {
        closeModal();
        resumeImportBatch(pending);
      };
    }
  });
}

async function startImportBatch(files) {
  const totalBytes = files.reduce((acc, f) => acc + (f.size || 0), 0);
  const headroom = await checkStorageHeadroom(totalBytes);
  if (!headroom.ok) {
    showModal({
      title: '容量不足エラー',
      bodyHtml: '<p>端末の空き容量が不足しているためインポートを中止しました。</p>',
      footerHtml: '<button type="button" class="btn btn-primary" data-close-err>閉じる</button>',
      onMount: (dlg) => { dlg.querySelector('[data-close-err]').onclick = () => closeModal(); }
    });
    return;
  }

  const zipDescriptors = files.map((f, idx) => ({
    index: idx,
    name: f.name,
    size: f.size,
    lastModified: f.lastModified || 0,
    blob: f
  }));

  await runImportSession({
    batchId: `batch_${Date.now()}`,
    zips: zipDescriptors,
    resumeState: null
  });
}

async function resumeImportBatch(pending) {
  await runImportSession({
    batchId: pending.batchId || `batch_${Date.now()}`,
    zips: pending.zips,
    resumeState: pending
  });
}

async function runImportSession({ batchId, zips, resumeState }) {
  isPanelMinimized = false;
  const existingHashes = await getExistingHashSet();
  const seenInBatch = new Set(resumeState?.seenHashes || []);

  const stagedBattles = resumeState?.stagedBattles || [];
  const stagedSalmon = resumeState?.stagedSalmon || [];
  const stagedUnrecognized = resumeState?.stagedUnrecognized || [];
  const stagedOriginals = resumeState?.stagedOriginals || [];
  const errors = resumeState?.errors || [];
  const perZipStats = resumeState?.perZipStats || zips.map((z) => ({
    name: z.name,
    addedBattles: 0,
    addedSalmon: 0,
    unrecognized: 0,
    duplicates: 0,
    errors: 0,
    abortedReason: ''
  }));

  activeJob = {
    running: true,
    cancelled: false,
    batchId,
    zips,
    phase: 'ZIPを展開準備中...',
    currentZipName: '',
    totalJsonCount: resumeState?.totalJsonCount || 0,
    processedCount: resumeState?.processedCount || 0,
    savedCount: stagedBattles.length + stagedSalmon.length + stagedUnrecognized.length,
    duplicateCount: resumeState?.duplicateCount || 0,
    errorCount: errors.length,
    startZipIndex: resumeState?.currentZipIndex || 0,
    startEntryIndex: resumeState?.currentEntryIndex || 0
  };

  renderFloatingPanel();

  const persistProgress = async (zipIndex, entryIndex) => {
    try {
      const totalBytes = zips.reduce((s, z) => s + (z.size || 0), 0);
      await saveImportTempSession({
        batchId,
        totalBytes,
        zips,
        currentZipIndex: zipIndex,
        currentEntryIndex: entryIndex,
        totalJsonCount: activeJob.totalJsonCount,
        processedCount: activeJob.processedCount,
        duplicateCount: activeJob.duplicateCount,
        seenHashes: Array.from(seenInBatch),
        stagedBattles,
        stagedSalmon,
        stagedUnrecognized,
        stagedOriginals,
        errors,
        perZipStats
      });
    } catch (err) {
      if (err && err.message === 'TEMP_QUOTA_4GB_EXCEEDED') {
        activeJob.cancelled = true;
        activeJob.abortReason = '一時保存容量上限（4GB）に到達したためインポートを中止しました。一時データは破棄されます（正式保存データは保護されます）。';
      }
    }
  };

  // Pre-scan entry counts if fresh run
  const zipReaders = [];
  try {
    activeJob.phase = 'ZIP構造を解析中...';
    renderFloatingPanel();

    let totalEstimated = 0;
    for (let zi = 0; zi < zips.length; zi++) {
      if (activeJob.cancelled) break;
      try {
        const res = await readZipEntriesSafe(zips[zi].blob);
        zipReaders.push(res);
        totalEstimated += res.jsonEntries.length;
      } catch (zipErr) {
        zipReaders.push(null);
        perZipStats[zi].abortedReason = zipErr?.message || 'ZIPファイルが破損しています';
        perZipStats[zi].errors += 1;
        errors.push({
          zipIndex: zi,
          zipName: zips[zi].name,
          filename: zips[zi].name,
          reason: perZipStats[zi].abortedReason,
          result: 'ZIP破損のためスキップ'
        });
        activeJob.errorCount = errors.length;
      }
    }

    if (!resumeState) {
      activeJob.totalJsonCount = totalEstimated;
    }

    const importedAt = new Date().toISOString();

    for (let zi = activeJob.startZipIndex; zi < zips.length; zi++) {
      if (activeJob.cancelled) break;
      const zr = zipReaders[zi];
      if (!zr) continue;

      activeJob.currentZipName = zips[zi].name;
      activeJob.phase = 'JSONを解析・重複チェック中...';
      renderFloatingPanel();

      const startEi = zi === activeJob.startZipIndex ? activeJob.startEntryIndex : 0;
      const entries = zr.jsonEntries;

      for (let ei = startEi; ei < entries.length; ei++) {
        if (activeJob.cancelled) break;
        const entry = entries[ei];

        try {
          const bytes = await entry.getBytes();
          const rawJson = decodeJsonBytes(bytes);
          let parsed;
          try {
            parsed = JSON.parse(rawJson);
          } catch {
            throw new Error('不正なJSON構文です');
          }

          const hash = await computeJsonSha256(parsed);
          const parts = entry.filename.split('/');
          const baseName = parts[parts.length - 1] || entry.filename;

          if (existingHashes.has(hash) || seenInBatch.has(hash)) {
            activeJob.duplicateCount++;
            perZipStats[zi].duplicates++;
          } else {
            seenInBatch.add(hash);
            const classified = classifyAndParseJson(parsed, hash, {
              filename: baseName,
              relativePath: entry.filename,
              batchId,
              importedAt
            });

            if (classified.category === 'battle') {
              stagedBattles.push(classified.record);
              perZipStats[zi].addedBattles++;
            } else if (classified.category === 'salmon') {
              stagedSalmon.push(classified.record);
              perZipStats[zi].addedSalmon++;
            } else {
              stagedUnrecognized.push(classified.record);
              perZipStats[zi].unrecognized++;
            }

            stagedOriginals.push({
              hash,
              filename: baseName,
              relativePath: entry.filename,
              duplicatePaths: [],
              rawJson // 保存時は元のJSON文字列を変更しない
            });
            activeJob.savedCount++;
          }
        } catch (fileErr) {
          perZipStats[zi].errors++;
          errors.push({
            zipIndex: zi,
            zipName: zips[zi].name,
            entryIndex: ei,
            filename: entry.filename,
            reason: fileErr?.message || '読み込み不能または解析エラー',
            result: 'スキップ'
          });
          activeJob.errorCount = errors.length;
        }

        activeJob.processedCount++;
        if (activeJob.processedCount % 25 === 0) {
          renderFloatingPanel();
          await persistProgress(zi, ei + 1);
          await new Promise((r) => setTimeout(r, 0));
        }
      }
    }

    if (activeJob.cancelled) {
      await clearPendingImportSession();
      const reason = activeJob.abortReason || 'インポートをキャンセルしました（今回の未確定データは破棄され、既存データは保護されています）。';
      activeJob.running = false;
      activeJob = null;
      renderFloatingPanel();
      showToast(reason, 4000);
      return;
    }

    // Commit phase
    activeJob.phase = 'データベースに確定保存中...';
    renderFloatingPanel();

    await putMany(STORES.BATTLES, stagedBattles);
    await putMany(STORES.SALMON, stagedSalmon);
    await putMany(STORES.UNRECOGNIZED, stagedUnrecognized);
    await putMany(STORES.ORIGINALS, stagedOriginals);
    await clearPendingImportSession();
    await reloadRecordsIntoState();

    const summary = {
      id: batchId,
      type: 'import_completed',
      createdAt: new Date().toISOString(),
      zipCount: zips.length,
      perZipStats,
      totalBattles: stagedBattles.length,
      totalSalmon: stagedSalmon.length,
      totalUnrecognized: stagedUnrecognized.length,
      totalDuplicates: activeJob.duplicateCount,
      totalErrors: errors.length,
      errors
    };

    await putItem(STORES.IMPORT_HISTORY, summary);
    emitStateEvent('importCompleted', summary);

    activeJob.running = false;
    const savedZips = zips;
    activeJob = null;
    renderFloatingPanel();
    showImportCompletionModal(summary, savedZips);
  } catch (fatalErr) {
    console.error('Import fatal error:', fatalErr);
    await clearPendingImportSession();
    activeJob = null;
    renderFloatingPanel();
    showToast(`インポート中止: ${fatalErr?.message || '予期しないエラー'}`, 4500);
  }
}

export function renderFloatingPanel() {
  const panel = document.getElementById('import-floating-panel');
  if (!panel) return;
  if (!activeJob) {
    panel.classList.add('hidden');
    panel.innerHTML = '';
    return;
  }

  panel.classList.remove('hidden');
  const total = Math.max(1, activeJob.totalJsonCount);
  const pct = Math.min(100, Math.round((activeJob.processedCount / total) * 100));

  if (isPanelMinimized) {
    panel.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
        <div style="flex:1;min-width:0;">
          <div style="font-size:12px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
            インポート中 (${pct}%) · ${escHtml(activeJob.currentZipName || '準備中')}
          </div>
          <div class="progress-track" style="margin-top:5px;">
            <div class="progress-fill" style="width:${pct}%"></div>
          </div>
        </div>
        <button type="button" class="icon-btn" id="import-panel-expand" aria-label="展開">${icon('expand', 20)}</button>
      </div>
    `;
    panel.querySelector('#import-panel-expand').onclick = () => {
      isPanelMinimized = false;
      renderFloatingPanel();
    };
    return;
  }

  panel.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:8px;">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
        <div style="font-weight:800;font-size:13px;">ZIPインポート進捗 (${pct}%)</div>
        <div style="display:flex;align-items:center;gap:4px;">
          <button type="button" class="icon-btn" id="import-panel-min" aria-label="最小化">${icon('minimize', 18)}</button>
        </div>
      </div>
      <div style="font-size:12px;color:var(--text-secondary);">
        <div>段階: ${escHtml(activeJob.phase)}</div>
        <div style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">処理中ZIP: ${escHtml(activeJob.currentZipName || '-')}</div>
      </div>
      <div class="progress-track">
        <div class="progress-fill" style="width:${pct}%"></div>
      </div>
      <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--text-muted);flex-wrap:wrap;gap:6px;">
        <span>読込: ${activeJob.processedCount} / ${activeJob.totalJsonCount}</span>
        <span>保存: ${activeJob.savedCount}</span>
        <span>重複: ${activeJob.duplicateCount}</span>
        <span>エラー: ${activeJob.errorCount}</span>
      </div>
      <div style="display:flex;justify-content:flex-end;">
        <button type="button" class="btn btn-sm btn-danger" id="import-panel-cancel">キャンセル</button>
      </div>
    </div>
  `;

  panel.querySelector('#import-panel-min').onclick = () => {
    isPanelMinimized = true;
    renderFloatingPanel();
  };
  panel.querySelector('#import-panel-cancel').onclick = () => {
    if (activeJob) activeJob.cancelled = true;
  };
}

function showImportCompletionModal(summary, sourceZips) {
  const perZipHtml = summary.perZipStats.map((z) => `
    <div class="card" style="padding:8px 10px;font-size:12px;">
      <div style="font-weight:700;margin-bottom:3px;word-break:break-all;">${escHtml(z.name)}</div>
      ${z.abortedReason
        ? `<div style="color:var(--danger);">${escHtml(z.abortedReason)}</div>`
        : `<div style="color:var(--text-secondary);">バトル +${z.addedBattles} · サーモンラン +${z.addedSalmon} · 重複 ${z.duplicates} · エラー ${z.errors}</div>`
      }
    </div>
  `).join('');

  const errorsHtml = summary.errors.length > 0 ? `
    <div style="margin-top:8px;">
      <div style="font-weight:700;font-size:13px;margin-bottom:6px;">エラー一覧 (${summary.errors.length}件)</div>
      <div style="display:flex;flex-direction:column;gap:5px;max-height:160px;overflow-y:auto;">
        ${summary.errors.map((e) => `
          <div style="font-size:11px;padding:6px 8px;background:var(--danger-soft);border-radius:6px;">
            <div><strong>${escHtml(e.filename)}</strong></div>
            <div>理由: ${escHtml(e.reason)} / 結果: ${escHtml(e.result)}</div>
          </div>
        `).join('')}
      </div>
    </div>
  ` : '';

  showModal({
    title: 'インポート完了',
    lockBackdrop: true,
    bodyHtml: `
      <div style="display:flex;flex-direction:column;gap:10px;">
        <div class="kpi-grid" style="margin-bottom:0;">
          <div class="kpi-card"><div class="kpi-label">処理ZIP数</div><div class="kpi-value">${summary.zipCount}</div></div>
          <div class="kpi-card"><div class="kpi-label">追加バトル</div><div class="kpi-value">${summary.totalBattles}</div></div>
          <div class="kpi-card"><div class="kpi-label">追加サーモンラン</div><div class="kpi-value">${summary.totalSalmon}</div></div>
          <div class="kpi-card"><div class="kpi-label">重複数 / エラー</div><div class="kpi-value">${summary.totalDuplicates} / ${summary.totalErrors}</div></div>
        </div>
        <div style="font-weight:700;font-size:13px;">ZIPごとの結果</div>
        <div style="display:flex;flex-direction:column;gap:6px;max-height:180px;overflow-y:auto;">
          ${perZipHtml}
        </div>
        ${errorsHtml}
      </div>
    `,
    footerHtml: `
      ${summary.errors.length > 0 && sourceZips ? '<button type="button" class="btn" id="import-retry-errors">エラーのみ再試行</button>' : ''}
      <button type="button" class="btn btn-primary" id="import-done-close">閉じる</button>
    `,
    onMount: (dlg) => {
      dlg.querySelector('#import-done-close').onclick = () => closeModal(true);
      const retryBtn = dlg.querySelector('#import-retry-errors');
      if (retryBtn) {
        retryBtn.onclick = () => {
          closeModal(true);
          retryFailedEntries(summary.errors, sourceZips);
        };
      }
    }
  });
}

async function retryFailedEntries(errors, sourceZips) {
  const targetZipIndices = Array.from(new Set(errors.map((e) => e.zipIndex).filter((i) => typeof i === 'number')));
  const retryZips = targetZipIndices.map((idx) => sourceZips[idx]).filter(Boolean);
  if (!retryZips.length) {
    showToast('再試行可能なZIPが見つかりません。ZIPを再選択してください。');
    return;
  }
  await startImportBatch(retryZips);
}

export async function getImportHistoryList() {
  const list = await getAll(STORES.IMPORT_HISTORY);
  return list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}
