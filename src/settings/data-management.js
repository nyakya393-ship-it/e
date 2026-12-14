import { icon, escHtml } from '../ui/icons.js';
import { popSubscreen } from '../core/router.js';
import { appState } from '../core/state.js';
import { showToast, formatBytes, formatDateTime } from '../ui/toast.js';
import { showModal, closeModal, showConfirmModal } from '../ui/modal.js';
import { getStorageEstimate, requestStoragePersistence } from '../database/storage.js';
import { getBackupSummary, createBackupZip, triggerBlobDownload } from '../database/backup.js';
import { restoreFromBackupZip } from '../database/restore.js';
import { moveRecordsToTrash } from '../database/trash.js';
import { getImageCacheStats, clearImageCache } from '../images/image-cache.js';
import { getImportHistoryList } from '../import/import-manager.js';

export async function renderDataManagementSubscreen(container) {
  const [est, imgStats, history] = await Promise.all([
    getStorageEstimate(),
    getImageCacheStats(),
    getImportHistoryList()
  ]);

  const usageRatio = est.supported && est.quota > 0 ? est.usage / est.quota : 0;
  const lowStorageWarn = usageRatio > 0.85;

  container.innerHTML = `
    <div class="subscreen-header">
      <button type="button" class="icon-btn" id="dm-back" aria-label="戻る">${icon('back', 22)}</button>
      <div style="font-weight:800;font-size:15px;flex:1;">データ管理</div>
    </div>
    <div class="subscreen-body">
      <div class="subscreen-inner" style="display:flex;flex-direction:column;gap:12px;">
        ${lowStorageWarn ? `<div class="banner-warn">${icon('error', 18)} <span>端末の保存容量が少なくなっています。不要なデータの整理をおすすめします。</span></div>` : ''}

        <div class="card">
          <div style="font-weight:800;font-size:14px;margin-bottom:8px;">保存容量</div>
          <div style="font-size:13px;color:var(--text-secondary);display:flex;flex-direction:column;gap:4px;">
            <div>バトル記録: ${appState.battles.length} 件 / サーモンラン記録: ${appState.salmonRuns.length} 件</div>
            <div>推定使用量: ${est.supported ? `${formatBytes(est.usage)} / ${formatBytes(est.quota)}` : 'ブラウザ非対応'}</div>
          </div>
          <div style="margin-top:10px;">
            <button type="button" class="btn btn-sm" id="dm-persist-btn">ストレージ永続化を要求</button>
          </div>
        </div>

        <div class="card">
          <div style="font-weight:800;font-size:14px;margin-bottom:8px;">バックアップ・復元</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary" id="dm-backup-btn">${icon('download', 16)} ZIPバックアップ</button>
            <button type="button" class="btn" id="dm-restore-btn">${icon('upload', 16)} バックアップ復元</button>
          </div>
        </div>

        <div class="card">
          <div style="font-weight:800;font-size:14px;margin-bottom:8px;">画像キャッシュ管理</div>
          <div style="font-size:13px;color:var(--text-secondary);margin-bottom:10px;">
            保存済み画像: ${imgStats.count} 件 (${formatBytes(imgStats.totalBytes)})<br>
            画像キャッシュを削除しても、バトル・サーモンラン・JSONデータは削除されません。
          </div>
          <button type="button" class="btn btn-sm" id="dm-clear-img-btn">${icon('trash', 15)} 画像キャッシュを削除</button>
        </div>

        <div class="card">
          <div style="font-weight:800;font-size:14px;margin-bottom:8px;">データ削除（ゴミ箱へ移動）</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-sm" id="dm-del-battle">バトルのみ削除</button>
            <button type="button" class="btn btn-sm" id="dm-del-salmon">サーモンランのみ削除</button>
            <button type="button" class="btn btn-sm" id="dm-del-single">個別記録を選択して削除</button>
            <button type="button" class="btn btn-sm btn-danger" id="dm-del-all">全削除</button>
          </div>
        </div>

        <div class="card">
          <div style="font-weight:800;font-size:14px;margin-bottom:8px;">インポート・管理履歴</div>
          ${history.length === 0 ? '<div style="font-size:12px;color:var(--text-muted);">履歴はありません</div>' : `
            <div style="display:flex;flex-direction:column;gap:6px;max-height:220px;overflow-y:auto;">
              ${history.slice(0, 30).map((h) => `
                <div style="font-size:12px;padding:7px 9px;background:var(--bg-subtle);border-radius:6px;">
                  <div style="color:var(--text-muted);">${escHtml(formatDateTime(h.createdAt))}</div>
                  ${h.type === 'temp_auto_deleted'
                    ? `<div>${escHtml(h.message)}</div>`
                    : `<div>ZIP ${h.zipCount}件 · バトル +${h.totalBattles} · サーモンラン +${h.totalSalmon} · 重複 ${h.totalDuplicates} · エラー ${h.totalErrors}</div>`
                  }
                </div>
              `).join('')}
            </div>
          `}
        </div>
      </div>
    </div>
  `;

  container.querySelector('#dm-back').onclick = () => popSubscreen();

  container.querySelector('#dm-persist-btn').onclick = async () => {
    const ok = await requestStoragePersistence();
    showToast(ok ? '永続ストレージが許可されました' : 'ブラウザにより自動管理されます');
  };

  container.querySelector('#dm-backup-btn').onclick = async () => {
    const sum = await getBackupSummary();
    const ok = await showConfirmModal({
      title: 'ZIPバックアップの作成',
      messageHtml: `以下のデータを <code>HoragaiBackup.zip</code> 形式で保存します。<br>バトル: ${sum.battleCount} 件 / サーモンラン: ${sum.salmonCount} 件 / 元JSON: ${sum.originalCount} 件`,
      confirmText: '作成する'
    });
    if (!ok) return;

    try {
      const res = await createBackupZip();
      triggerBlobDownload(res.blob, res.filename);
      showModal({
        title: 'バックアップ完了',
        bodyHtml: `
          <div style="line-height:1.6;">
            <div>ファイル名: <strong>${escHtml(res.filename)}</strong></div>
            <div>バトル: ${res.counts.battles} 件 / サーモンラン: ${res.counts.salmon} 件 / 元JSON: ${res.counts.originals} 件</div>
          </div>
        `,
        footerHtml: '<button type="button" class="btn btn-primary" id="bk-done">閉じる</button>',
        onMount: (dlg) => { dlg.querySelector('#bk-done').onclick = () => closeModal(); }
      });
    } catch (err) {
      showToast(`バックアップ失敗: ${err?.message || 'エラー'}`);
    }
  };

  container.querySelector('#dm-restore-btn').onclick = () => {
    const input = document.getElementById('restore-file-input');
    if (!input) return;
    input.value = '';
    input.onchange = (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      showRestoreModeModal(file, () => renderDataManagementSubscreen(container));
    };
    input.click();
  };

  container.querySelector('#dm-clear-img-btn').onclick = async () => {
    const ok = await showConfirmModal({
      title: '画像キャッシュの削除',
      messageHtml: '保存済みの画像キャッシュを削除します。バトル・サーモンラン・JSONデータは保持されます。',
      confirmText: '削除する',
      danger: true
    });
    if (!ok) return;
    await clearImageCache();
    showToast('画像キャッシュを削除しました');
    renderDataManagementSubscreen(container);
  };

  container.querySelector('#dm-del-battle').onclick = async () => {
    if (!appState.battles.length) return showToast('削除するバトル記録がありません');
    const ok = await showConfirmModal({
      title: 'バトル記録の削除',
      messageHtml: `バトル記録 ${appState.battles.length} 件をゴミ箱へ移動しますか？`,
      confirmText: 'ゴミ箱へ移動',
      danger: true
    });
    if (!ok) return;
    const res = await moveRecordsToTrash('battle', appState.battles);
    handleTrashMoveResult(res, container);
  };

  container.querySelector('#dm-del-salmon').onclick = async () => {
    if (!appState.salmonRuns.length) return showToast('削除するサーモンラン記録がありません');
    const ok = await showConfirmModal({
      title: 'サーモンラン記録の削除',
      messageHtml: `サーモンラン記録 ${appState.salmonRuns.length} 件をゴミ箱へ移動しますか？`,
      confirmText: 'ゴミ箱へ移動',
      danger: true
    });
    if (!ok) return;
    const res = await moveRecordsToTrash('salmon', appState.salmonRuns);
    handleTrashMoveResult(res, container);
  };

  container.querySelector('#dm-del-single').onclick = () => {
    showIndividualDeleteModal(() => renderDataManagementSubscreen(container));
  };

  container.querySelector('#dm-del-all').onclick = () => {
    const bCount = appState.battles.length;
    const sCount = appState.salmonRuns.length;
    if (bCount + sCount === 0) return showToast('削除する記録がありません');

    const phrase = '全削除';
    showModal({
      title: '全データの削除確認',
      bodyHtml: `
        <div style="display:flex;flex-direction:column;gap:10px;">
          <div>以下の記録をゴミ箱へ移動します：</div>
          <div class="card" style="font-size:13px;">
            <div>バトル: ${bCount} 件</div>
            <div>サーモンラン: ${sCount} 件</div>
          </div>
          <div style="font-size:12px;color:var(--text-secondary);">実行するには確認のため「<strong>${phrase}</strong>」と入力してください。</div>
          <input type="text" id="del-all-phrase" class="btn" placeholder="${phrase}" style="text-align:left;width:100%;">
        </div>
      `,
      footerHtml: `
        <button type="button" class="btn" id="del-all-cancel">キャンセル</button>
        <button type="button" class="btn btn-danger" id="del-all-ok" disabled>ゴミ箱へ移動</button>
      `,
      onMount: (dlg) => {
        const inp = dlg.querySelector('#del-all-phrase');
        const okBtn = dlg.querySelector('#del-all-ok');
        inp.oninput = () => { okBtn.disabled = inp.value.trim() !== phrase; };
        dlg.querySelector('#del-all-cancel').onclick = () => closeModal();
        okBtn.onclick = async () => {
          closeModal();
          if (appState.battles.length) {
            const r1 = await moveRecordsToTrash('battle', appState.battles);
            if (r1.blocked) {
              showToast(r1.reason || 'ゴミ箱が満杯です');
              return;
            }
          }
          if (appState.salmonRuns.length) {
            const r2 = await moveRecordsToTrash('salmon', appState.salmonRuns);
            if (r2.blocked) {
              showToast(r2.reason || 'ゴミ箱が満杯です');
              return;
            }
          }
          showToast('全記録をゴミ箱へ移動しました');
          renderDataManagementSubscreen(container);
        };
      }
    });
  };
}

function handleTrashMoveResult(res, container) {
  if (res.blocked && res.moved === 0) {
    showToast(res.reason || 'ゴミ箱の容量上限に達しているため移動できません', 4000);
    return;
  }
  if (res.usage && res.usage.percent >= 90) {
    showToast(`ゴミ箱へ ${res.moved} 件移動しました（ゴミ箱使用率 ${res.usage.percent}% 警告）`, 3800);
  } else if (res.usage && res.usage.percent >= 80) {
    showToast(`ゴミ箱へ ${res.moved} 件移動しました（ゴミ箱使用率 ${res.usage.percent}%）`, 3200);
  } else {
    showToast(`${res.moved} 件をゴミ箱へ移動しました`);
  }
  renderDataManagementSubscreen(container);
}

function showRestoreModeModal(file, onDone) {
  showModal({
    title: 'バックアップ復元方法の選択',
    bodyHtml: `
      <div style="display:flex;flex-direction:column;gap:10px;font-size:13px;">
        <div>ファイル: <strong>${escHtml(file.name)}</strong></div>
        <div class="card">
          <strong>追加・統合</strong>：既存データを保持し、新規データのみ追加します（重複はスキップ）。
        </div>
        <div class="card">
          <strong>全置換</strong>：一時領域で検証完了後、現在のデータをバックアップ内容で置き換えます。
        </div>
      </div>
    `,
    footerHtml: `
      <button type="button" class="btn" id="rs-cancel">キャンセル</button>
      <button type="button" class="btn btn-primary" id="rs-merge">追加・統合</button>
      <button type="button" class="btn btn-danger" id="rs-replace">全置換</button>
    `,
    onMount: (dlg) => {
      dlg.querySelector('#rs-cancel').onclick = () => closeModal();
      dlg.querySelector('#rs-merge').onclick = async () => {
        closeModal();
        try {
          const res = await restoreFromBackupZip(file, 'merge');
          showToast(`復元完了: バトル +${res.addedBattles} / サーモンラン +${res.addedSalmon} (重複スキップ ${res.skipped})`);
          onDone();
        } catch (err) {
          showToast(`復元失敗: ${err?.message || 'エラー'}`, 4000);
        }
      };
      dlg.querySelector('#rs-replace').onclick = async () => {
        closeModal();
        const ok = await showConfirmModal({
          title: '全置換の確認',
          messageHtml: '現在のバトル・サーモンランデータをバックアップ内容で完全に置き換えます。失敗した場合は既存データが維持されます。実行しますか？',
          confirmText: '全置換を実行',
          danger: true
        });
        if (!ok) return;
        try {
          const res = await restoreFromBackupZip(file, 'replace');
          showToast(`全置換完了: バトル ${res.addedBattles} 件 / サーモンラン ${res.addedSalmon} 件`);
          onDone();
        } catch (err) {
          showToast(`全置換失敗（既存データは維持されました）: ${err?.message || 'エラー'}`, 4500);
        }
      };
    }
  });
}

function showIndividualDeleteModal(onDone) {
  const combined = [
    ...appState.battles.map((b) => ({ cat: 'battle', rec: b, label: `${formatDateTime(b.playedTime)} · ${b.modeLabel} (${b.stageName})` })),
    ...appState.salmonRuns.map((s) => ({ cat: 'salmon', rec: s, label: `${formatDateTime(s.playedTime)} · ${s.kindLabel} (${s.stageName})` }))
  ].sort((a, b) => new Date(b.rec.playedTime || 0) - new Date(a.rec.playedTime || 0));

  const selected = new Set();

  showModal({
    title: '個別記録を選択して削除',
    bodyHtml: `
      <div style="display:flex;flex-direction:column;gap:6px;max-height:52dvh;overflow-y:auto;">
        ${combined.slice(0, 150).map((item, i) => `
          <label class="card" style="display:flex;align-items:center;gap:8px;padding:8px 10px;cursor:pointer;font-size:12px;">
            <input type="checkbox" data-ind-idx="${i}">
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escHtml(item.label)}</span>
          </label>
        `).join('')}
        ${combined.length > 150 ? '<div style="font-size:11px;color:var(--text-muted);">最新150件を表示中</div>' : ''}
      </div>
    `,
    footerHtml: `
      <button type="button" class="btn" id="ind-cancel">キャンセル</button>
      <button type="button" class="btn btn-danger" id="ind-del">ゴミ箱へ移動</button>
    `,
    onMount: (dlg) => {
      dlg.querySelectorAll('[data-ind-idx]').forEach((cb) => {
        cb.onchange = () => {
          const i = Number(cb.dataset.indIdx);
          if (cb.checked) selected.add(i);
          else selected.delete(i);
        };
      });
      dlg.querySelector('#ind-cancel').onclick = () => closeModal();
      dlg.querySelector('#ind-del').onclick = async () => {
        if (!selected.size) return closeModal();
        const bList = [];
        const sList = [];
        selected.forEach((i) => {
          const it = combined[i];
          if (it.cat === 'battle') bList.push(it.rec);
          else sList.push(it.rec);
        });
        closeModal();
        if (bList.length) await moveRecordsToTrash('battle', bList);
        if (sList.length) await moveRecordsToTrash('salmon', sList);
        showToast(`${selected.size} 件をゴミ箱へ移動しました`);
        onDone();
      };
    }
  });
}
