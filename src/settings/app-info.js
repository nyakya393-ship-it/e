import { icon } from '../ui/icons.js';
import { popSubscreen } from '../core/router.js';

export const APP_VERSION = '1.0.0';

export function renderAppInfoSubscreen(container) {
  container.innerHTML = `
    <div class="subscreen-header">
      <button type="button" class="icon-btn" id="ai-back" aria-label="戻る">${icon('back', 22)}</button>
      <div style="font-weight:800;font-size:15px;flex:1;">アプリ情報</div>
    </div>
    <div class="subscreen-body">
      <div class="subscreen-inner" style="display:flex;flex-direction:column;gap:12px;">
        <div class="card" style="display:flex;align-items:center;gap:14px;">
          <img src="./assets/icons/icon-192.png" alt="Horagai Bay Viewer" style="width:54px;height:54px;border-radius:14px;">
          <div>
            <div style="font-size:18px;font-weight:800;">Horagai Bay Viewer</div>
            <div style="font-size:13px;color:var(--text-secondary);">バージョン ${APP_VERSION}</div>
          </div>
        </div>

        <div class="card">
          <div style="font-weight:800;font-size:14px;margin-bottom:6px;">アプリについて</div>
          <div style="font-size:13px;color:var(--text-secondary);line-height:1.6;">
            ホラガイベイ（Conch Bay）からエクスポートされたZIPデータを取り込み、バトルおよびサーモンランの記録をローカル端末内で安全に閲覧・検索・分析できる静的Webアプリ（PWA対応）です。データはすべてお使いのブラウザ（IndexedDB）に保存され、外部サーバーへ送信されません。
          </div>
        </div>

        <div class="card">
          <div style="font-weight:800;font-size:14px;margin-bottom:6px;">最新の更新内容 (v${APP_VERSION})</div>
          <ul style="margin:0;padding-left:18px;font-size:13px;color:var(--text-secondary);line-height:1.7;">
            <li>ZIPインポート（複数ZIP対応・SHA-256重複判定・中断/再開・エラー再試行）を実装</li>
            <li>バトル一覧・詳細（トリカラバトル・イベントマッチ・表彰・プレイヤー詳細）を実装</li>
            <li>サーモンラン一覧・詳細（3WAVE/5WAVE・特殊WAVE・オオモノ/オカシラ・プレイヤー詳細）を実装</li>
            <li>バトル/サーモンラン分析・ランキング・全体画像出力を実装</li>
            <li>ZIPバックアップ/復元・ゴミ箱・シンタックスハイライト付きJSONビューア・画像キャッシュを実装</li>
          </ul>
        </div>

        <div class="card">
          <div style="font-weight:800;font-size:14px;margin-bottom:6px;">更新履歴</div>
          <div style="font-size:13px;color:var(--text-secondary);">
            <div><strong>v1.0.0</strong> (2026/12/14) — 初回リリース版</div>
          </div>
        </div>
      </div>
    </div>
  `;

  container.querySelector('#ai-back').onclick = () => popSubscreen();
}
