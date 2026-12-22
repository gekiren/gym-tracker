type TriggerFn = (reason: string, delayMs?: number) => void;
type FlushFn = (reason?: string) => Promise<void>;
type EnsureFreshFn = (reason?: string, options?: { bypassBackoff?: boolean }) => Promise<void>;
type DisconnectFn = () => Promise<void>;

let triggerHandler: TriggerFn | null = null;
let flushHandler: FlushFn | null = null;
let ensureFreshHandler: EnsureFreshFn | null = null;
let disconnectHandler: DisconnectFn | null = null;
let suppressionDepth = 0;

/**
 * googleDriveSyncService 側から実行ハンドラを登録する（循環参照防止のため分離）
 */
export function registerDriveSyncHandlers(handlers: {
  triggerDebounced: TriggerFn;
  flushPending: FlushFn;
  ensureFresh?: EnsureFreshFn;
  disconnectDrive?: DisconnectFn;
}) {
  triggerHandler = handlers.triggerDebounced;
  flushHandler = handlers.flushPending;
  if (handlers.ensureFresh) {
    ensureFreshHandler = handlers.ensureFresh;
  }
  if (handlers.disconnectDrive) {
    disconnectHandler = handlers.disconnectDrive;
  }
}

/**
 * バッチ適用中（AI提案のDB反映時など）の自動アップロード再トリガーを一時抑止する
 */
export async function withDriveTriggerSuppressed<T>(fn: () => Promise<T>): Promise<T> {
  suppressionDepth += 1;
  try {
    return await fn();
  } finally {
    suppressionDepth = Math.max(0, suppressionDepth - 1);
  }
}

export function isDriveTriggerSuppressed(): boolean {
  return suppressionDepth > 0;
}

/**
 * データ変更時に呼び出すデバウンス付き Google Drive アップロードトリガー
 */
export function triggerDebouncedDriveUpload(reason: string, delayMs: number = 10000): void {
  if (suppressionDepth > 0) return;
  triggerHandler?.(reason, delayMs);
}

/**
 * バックグラウンド移行時など、保留中の変更を即時アップロードする
 */
export async function flushPendingDriveUpload(reason: string = 'background'): Promise<void> {
  if (!flushHandler) return;
  await flushHandler(reason);
}

/**
 * 起動・復帰・定期チェック時に未送信変更・片側遅延・日付変更を検出して同期を回復する
 */
export async function ensureFreshDriveUpload(
  reason: string = 'foreground',
  options?: { bypassBackoff?: boolean }
): Promise<void> {
  if (!ensureFreshHandler) return;
  await ensureFreshHandler(reason, options);
}

/**
 * Googleアカウントのサインアウト時に Drive 連携状態も安全にリセットする
 */
export async function notifyDriveAccountDisconnected(): Promise<void> {
  if (!disconnectHandler) return;
  await disconnectHandler();
}
