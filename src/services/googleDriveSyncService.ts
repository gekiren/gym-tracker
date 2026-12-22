import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { getSettings, saveSetting, getSettingValue } from '../db/database';
import { useGoogleDriveSyncStore } from '../store/googleDriveSyncStore';
import {
  authorizeGoogleDrive,
  createDriveFolder,
  downloadTextFileById,
  DriveAuthCancelledError,
  DriveFileMetadata,
  ensureDriveFolder,
  findFileInFolder,
  getDriveAccessToken,
  listDriveFolders,
  upsertTextFileInFolder,
} from './googleDrive/driveApiClient';
import {
  buildAgentGuideMarkdown,
  buildDriveExportBundle,
  buildInitialProposalTemplate,
} from './googleDrive/drivePayloadBuilder';
import {
  applyAiAgentProposalToApp,
  isNewPendingProposal,
  loadAppliedHistory,
  loadSavedAdvices,
  parseProposalsJson,
  summarizeProposal,
} from './googleDrive/driveProposalApplier';
import {
  registerDriveSyncHandlers,
  withDriveTriggerSuppressed,
} from './googleDrive/driveSyncTrigger';
import {
  AiAgentProposalsPayload,
  DEFAULT_GOOGLE_DRIVE_SYNC_SETTINGS,
  GoogleDriveSyncSettings,
  PendingDriveProposal,
  RestorePauseState,
} from './googleDrive/types';

export const DRIVE_SYNC_SETTINGS_KEY = 'google_drive_sync_settings';
export const DRIVE_FILES = {
  SUMMARY_MD: 'trainer_context_summary.md',
  RECORDS_JSON: 'app_records_export.json',
  PROPOSALS_JSON: 'ai_agent_proposals.json',
  GUIDE_MD: 'AI_AGENT_GUIDE.md',
} as const;

const RESTORE_PAUSE_FILE_URI = FileSystem.documentDirectory
  ? `${FileSystem.documentDirectory}google_drive_restore_pause.json`
  : null;

const MIN_AUTO_CHECK_INTERVAL_MS = 30 * 1000;
const DEFAULT_UPLOAD_DEBOUNCE_MS = 8 * 1000;
const MAX_UPLOAD_WAIT_MS = 30 * 1000;
const RETRY_BASE_DELAY_MS = 15 * 1000;
const RETRY_MAX_DELAY_MS = 5 * 60 * 1000;
const AUTH_RETRY_DELAY_MS = 5 * 60 * 1000;

let uploadDebounceTimer: ReturnType<typeof setTimeout> | null = null;
let retryUploadTimer: ReturnType<typeof setTimeout> | null = null;
let debounceWindowStartedAt: number | null = null;
let hasPendingUploadChanges = false;
let pendingReasonInMemory = 'data_change';
let inMemorySourceRevision = 0;
let settingsLoadedOnce = false;
let inFlightUploadPromise: Promise<{ success: boolean; error?: string; skippedReason?: string }> | null = null;
let queuedFollowUpUpload: {
  interactive: boolean;
  bypassRestorePause: boolean;
  reason: string;
  force: boolean;
} | null = null;
let settingsWriteQueue: Promise<unknown> = Promise.resolve();
let isDownloadingNow = false;
let isAuthorizingDriveNow = false;
let lastAutoCheckTimestamp = 0;

function toLocalDateISO(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function isAuthLikeError(msg?: string): boolean {
  if (!msg) return false;
  const lower = msg.toLowerCase();
  return (
    lower.includes('401') ||
    lower.includes('403') ||
    lower.includes('未認証') ||
    lower.includes('サインインしていません') ||
    lower.includes('権限') ||
    lower.includes('アクセストークン')
  );
}

function clearUploadTimers(): void {
  if (uploadDebounceTimer) {
    clearTimeout(uploadDebounceTimer);
    uploadDebounceTimer = null;
  }
  if (retryUploadTimer) {
    clearTimeout(retryUploadTimer);
    retryUploadTimer = null;
  }
  debounceWindowStartedAt = null;
}

function scheduleRetryTimer(delayMs: number, reason: string): void {
  if (retryUploadTimer) {
    clearTimeout(retryUploadTimer);
    retryUploadTimer = null;
  }
  retryUploadTimer = setTimeout(() => {
    retryUploadTimer = null;
    ensureFreshDriveUploadImpl(`retry_${reason}`, { bypassBackoff: true }).catch((err) => {
      console.warn('[GoogleDriveSync] Scheduled retry upload failed:', err);
    });
  }, Math.max(1000, delayMs));
}

function runSettingsExclusive<T>(fn: () => Promise<T>): Promise<T> {
  const next = settingsWriteQueue.then(fn, fn);
  settingsWriteQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

/**
 * バックアップ復元直前（Updates.reloadAsync() の前）に呼び出し、
 * DB外のローカルファイルへ「Drive自動アップロード一時停止フラグ」を保存する。
 */
export async function markBackupRestoredForDriveSync(sourceName?: string): Promise<void> {
  if (!RESTORE_PAUSE_FILE_URI) return;
  try {
    const payload: RestorePauseState = {
      paused: true,
      restoredAt: new Date().toISOString(),
      sourceName,
    };
    await FileSystem.writeAsStringAsync(RESTORE_PAUSE_FILE_URI, JSON.stringify(payload));
    useGoogleDriveSyncStore.getState().setRestorePause(payload);
  } catch (err) {
    console.warn('[GoogleDriveSync] Failed to write restore pause flag:', err);
  }
}

export async function loadRestorePauseState(): Promise<RestorePauseState | null> {
  if (!RESTORE_PAUSE_FILE_URI) return null;
  try {
    const info = await FileSystem.getInfoAsync(RESTORE_PAUSE_FILE_URI);
    if (!info.exists) {
      useGoogleDriveSyncStore.getState().setRestorePause(null);
      return null;
    }
    const raw = await FileSystem.readAsStringAsync(RESTORE_PAUSE_FILE_URI);
    const parsed = JSON.parse(raw) as RestorePauseState;
    if (parsed?.paused) {
      useGoogleDriveSyncStore.getState().setRestorePause(parsed);
      return parsed;
    }
    useGoogleDriveSyncStore.getState().setRestorePause(null);
    return null;
  } catch (err) {
    console.warn('[GoogleDriveSync] Failed to read restore pause flag:', err);
    return null;
  }
}

async function clearRestorePauseFlagFile(): Promise<void> {
  if (!RESTORE_PAUSE_FILE_URI) return;
  try {
    const info = await FileSystem.getInfoAsync(RESTORE_PAUSE_FILE_URI);
    if (info.exists) {
      await FileSystem.deleteAsync(RESTORE_PAUSE_FILE_URI, { idempotent: true });
    }
  } catch (err) {
    console.warn('[GoogleDriveSync] Failed to clear restore pause flag:', err);
  } finally {
    useGoogleDriveSyncStore.getState().setRestorePause(null);
  }
}

export async function loadDriveSyncSettings(): Promise<GoogleDriveSyncSettings> {
  try {
    const all = await getSettings();
    const raw = all[DRIVE_SYNC_SETTINGS_KEY];
    const parsed = raw ? JSON.parse(raw) : {};
    const merged: GoogleDriveSyncSettings = {
      ...DEFAULT_GOOGLE_DRIVE_SYNC_SETTINGS,
      ...parsed,
    };
    settingsLoadedOnce = true;
    if (typeof merged.sourceRevision === 'number' && merged.sourceRevision > inMemorySourceRevision) {
      inMemorySourceRevision = merged.sourceRevision;
    }
    if (merged.pendingUpload) {
      hasPendingUploadChanges = true;
      if (merged.pendingUploadReason) {
        pendingReasonInMemory = merged.pendingUploadReason;
      }
    }
    useGoogleDriveSyncStore.getState().setSettings(merged);
    return merged;
  } catch {
    useGoogleDriveSyncStore.getState().setSettings(DEFAULT_GOOGLE_DRIVE_SYNC_SETTINGS);
    return DEFAULT_GOOGLE_DRIVE_SYNC_SETTINGS;
  }
}

async function mutateDriveSyncSettings(
  updater: (current: GoogleDriveSyncSettings) => Partial<GoogleDriveSyncSettings>
): Promise<GoogleDriveSyncSettings> {
  return runSettingsExclusive(async () => {
    const current = await loadDriveSyncSettings();
    const patch = updater(current);
    const next: GoogleDriveSyncSettings = {
      ...current,
      ...patch,
    };
    await withDriveTriggerSuppressed(async () => {
      await saveSetting(DRIVE_SYNC_SETTINGS_KEY, JSON.stringify(next));
    });
    settingsLoadedOnce = true;
    if (typeof next.sourceRevision === 'number' && next.sourceRevision > inMemorySourceRevision) {
      inMemorySourceRevision = next.sourceRevision;
    }
    useGoogleDriveSyncStore.getState().setSettings(next);
    return next;
  });
}

export async function saveDriveSyncSettings(
  partial: Partial<GoogleDriveSyncSettings>
): Promise<GoogleDriveSyncSettings> {
  let enabledSummaryAfterDisable = false;
  let enabledUploadAfterOff = false;
  const saved = await mutateDriveSyncSettings((current) => {
    if (partial.includeMarkdownSummary === true && current.includeMarkdownSummary === false) {
      enabledSummaryAfterDisable = true;
    }
    if (
      (partial.enabled === true && !current.enabled) ||
      (partial.autoUpload === true && !current.autoUpload)
    ) {
      enabledUploadAfterOff = true;
    }
    return partial;
  });

  if (
    saved.enabled &&
    saved.autoUpload &&
    saved.connectedEmail &&
    (enabledSummaryAfterDisable || enabledUploadAfterOff)
  ) {
    if (enabledSummaryAfterDisable) {
      scheduleDebouncedDriveUpload('include_summary_enabled', 1000);
    } else {
      ensureFreshDriveUploadImpl('sync_enabled', { bypassBackoff: true }).catch((err) => {
        console.warn('[GoogleDriveSync] Catch-up upload after enable failed:', err);
      });
    }
  }

  return saved;
}

async function persistDirtyUploadState(reason: string): Promise<number> {
  inMemorySourceRevision += 1;
  const nextRev = inMemorySourceRevision;
  hasPendingUploadChanges = true;
  pendingReasonInMemory = reason;
  const nowIso = new Date().toISOString();

  await mutateDriveSyncSettings((current) => ({
    pendingUpload: true,
    pendingUploadReason: reason,
    pendingUploadSince: current.pendingUploadSince || nowIso,
    sourceRevision: Math.max(nextRev, (current.sourceRevision ?? 0) + 1),
  })).catch((err) => {
    console.warn('[GoogleDriveSync] Failed to persist dirty upload flag:', err);
  });

  return inMemorySourceRevision;
}

/**
 * テスト用: メモリ上の実行状態（タイマー・キュー・リビジョン等）をリセットする
 */
export function resetDriveSyncRuntimeStateForTests(): void {
  clearUploadTimers();
  hasPendingUploadChanges = false;
  pendingReasonInMemory = 'data_change';
  inMemorySourceRevision = 0;
  settingsLoadedOnce = false;
  inFlightUploadPromise = null;
  queuedFollowUpUpload = null;
  settingsWriteQueue = Promise.resolve();
  isDownloadingNow = false;
  isAuthorizingDriveNow = false;
  lastAutoCheckTimestamp = 0;
}

/**
 * ストアと設定を初期化し、起動時の復元保護状態・履歴をロードする
 */
export async function initGoogleDriveSync(): Promise<{
  settings: GoogleDriveSyncSettings;
  restorePause: RestorePauseState | null;
}> {
  const [settings, restorePause, advices, appliedHistory] = await Promise.all([
    loadDriveSyncSettings(),
    loadRestorePauseState(),
    loadSavedAdvices(),
    loadAppliedHistory(),
  ]);

  const store = useGoogleDriveSyncStore.getState();
  store.setAdvices(advices);
  store.setAppliedHistory(appliedHistory);

  if (settings.enabled && settings.autoUpload && settings.connectedEmail && !restorePause?.paused) {
    ensureFreshDriveUploadImpl('launch', { bypassBackoff: true }).catch((err) => {
      console.warn('[GoogleDriveSync] Catch-up upload on launch failed:', err);
    });
  }

  if (settings.enabled && settings.autoDownload) {
    // 復元直後であっても読み込みチェック自体は安全（Driveの更新をローカルへ提案として取得するだけ）
    checkDriveForProposals({ interactive: false, reason: 'launch' }).catch((err) => {
      console.warn('[GoogleDriveSync] Proposal check on launch failed:', err);
    });
  }

  return { settings, restorePause };
}

/**
 * Google Sign-In + Drive スコープ接続を対話的に行い、初回フォルダ・ガイドを作成する
 */
export async function connectGoogleDriveAccount(): Promise<{
  success: boolean;
  email?: string;
  error?: string;
  cancelled?: boolean;
}> {
  isAuthorizingDriveNow = true;
  try {
    const auth = await authorizeGoogleDrive();
    if (auth.cancelled) {
      return { success: false, cancelled: true };
    }
    if (!auth.success) {
      await saveDriveSyncSettings({ lastError: auth.error });
      return auth;
    }

    const current = await loadDriveSyncSettings();
    const targetFolderName = current.folderName || 'TreNote_AI_Sync';
    const folderId = await ensureDriveFolder(
      targetFolderName,
      current.folderId,
      true
    );

    const folderDisplayPath =
      current.folderId && folderId === current.folderId && current.folderPath
        ? current.folderPath
        : `マイドライブ / ${targetFolderName}`;
    await saveDriveSyncSettings({
      enabled: true,
      connectedEmail: auth.email,
      folderId,
      folderName: targetFolderName,
      folderPath: folderDisplayPath,
      lastError: undefined,
    });

    // 初回連携時にガイドとテンプレートを準備（復元一時停止中でなければ即アップロードも実施）
    const pause = await loadRestorePauseState();
    if (!pause?.paused) {
      await uploadAppRecordsToDrive({ interactive: true, reason: 'initial_connect' });
    } else {
      await ensureGuideAndTemplateInFolder(folderId, true, {
        folderPath: folderDisplayPath,
        overwriteGuide: true,
      });
    }

    return { success: true, email: auth.email };
  } catch (error: any) {
    if (error instanceof DriveAuthCancelledError) {
      return { success: false, cancelled: true };
    }
    const msg = error?.message || 'Googleドライブの初期設定に失敗しました';
    await saveDriveSyncSettings({ lastError: msg });
    return { success: false, error: msg };
  } finally {
    isAuthorizingDriveNow = false;
  }
}

/**
 * Googleドライブ連携を解除し、自動同期設定・接続先情報をリセットする（ローカル記録・提案履歴は保持）
 */
export async function disconnectGoogleDriveAccount(): Promise<void> {
  clearUploadTimers();
  hasPendingUploadChanges = false;
  queuedFollowUpUpload = null;
  await saveDriveSyncSettings({
    enabled: false,
    connectedEmail: undefined,
    folderId: undefined,
    folderPath: undefined,
    lastError: undefined,
    pendingUpload: false,
    pendingUploadReason: undefined,
    pendingUploadSince: undefined,
    lastContentHash: undefined,
    lastGeneratedDate: undefined,
    lastSnapshotId: undefined,
    lastSnapshotExportedAt: undefined,
    lastSnapshotRevision: undefined,
    recordsJsonFileId: undefined,
    summaryMdFileId: undefined,
    proposalsJsonFileId: undefined,
    guideMdFileId: undefined,
    recordsJsonUploadedSnapshotId: undefined,
    recordsJsonUploadedRevision: undefined,
    summaryMdUploadedSnapshotId: undefined,
    summaryMdUploadedRevision: undefined,
    retryCount: 0,
    nextRetryAt: undefined,
  });
  useGoogleDriveSyncStore
    .getState()
    .setLastStatusMessage('Googleドライブ連携を解除しました');
}

/**
 * Googleドライブ内のフォルダ一覧を取得する（ピッカーモーダル用・対話認証付き）
 */
export async function browseDriveFolders(
  parentId: string = 'root'
): Promise<DriveFileMetadata[]> {
  return await listDriveFolders(parentId, true);
}

/**
 * ピッカーで選んだ既存フォルダを同期先に設定し、指示用MDファイル (AI_AGENT_GUIDE.md) を保存する
 */
export async function selectDriveSyncFolder(params: {
  id: string;
  name: string;
  path?: string;
}): Promise<{
  settings: GoogleDriveSyncSettings;
  guideSaved: boolean;
  guideError?: string;
}> {
  const displayPath = params.path || `マイドライブ / ${params.name}`;
  const tokenInfo = await getDriveAccessToken({ interactive: false }).catch(() => ({
    accessToken: null,
    email: undefined,
  }));

  const currentSettings = await loadDriveSyncSettings();
  const folderChanged = Boolean(currentSettings.folderId !== params.id);

  let updated = await saveDriveSyncSettings({
    folderId: params.id,
    folderName: params.name,
    folderPath: displayPath,
    ...(tokenInfo.email ? { connectedEmail: tokenInfo.email } : {}),
    lastError: undefined,
    ...(folderChanged
      ? {
          recordsJsonFileId: undefined,
          summaryMdFileId: undefined,
          proposalsJsonFileId: undefined,
          guideMdFileId: undefined,
          recordsJsonUploadedSnapshotId: undefined,
          recordsJsonUploadedRevision: undefined,
          summaryMdUploadedSnapshotId: undefined,
          summaryMdUploadedRevision: undefined,
          lastContentHash: undefined,
          lastSnapshotId: undefined,
          lastSnapshotExportedAt: undefined,
          lastSnapshotRevision: undefined,
        }
      : {}),
  });

  try {
    await ensureGuideAndTemplateInFolder(params.id, true, {
      folderPath: displayPath,
      overwriteGuide: true,
    });
    if (!updated.connectedEmail) {
      const postTokenInfo = await getDriveAccessToken({ interactive: false }).catch(() => ({
        accessToken: null,
        email: undefined,
      }));
      if (postTokenInfo.email) {
        updated = await saveDriveSyncSettings({ connectedEmail: postTokenInfo.email });
      }
    }
    useGoogleDriveSyncStore
      .getState()
      .setLastStatusMessage(`同期フォルダを設定し、${DRIVE_FILES.GUIDE_MD} を保存しました: ${displayPath}`);
    return { settings: updated, guideSaved: true };
  } catch (err: any) {
    const guideError = err?.message || `${DRIVE_FILES.GUIDE_MD} の保存に失敗しました`;
    console.warn('[GoogleDriveSync] Failed to initialize files in selected folder:', err);
    updated = await saveDriveSyncSettings({ lastError: guideError });
    useGoogleDriveSyncStore
      .getState()
      .setLastStatusMessage(`フォルダ設定済み（指示MD保存エラー: ${guideError}）`);
    return { settings: updated, guideSaved: false, guideError };
  }
}

/**
 * Googleドライブ上に新規フォルダを作成し、そのまま同期先に設定する
 */
export async function createAndSelectDriveFolder(params: {
  folderName: string;
  parentId?: string;
  parentPath?: string;
}): Promise<{
  folder: DriveFileMetadata;
  settings: GoogleDriveSyncSettings;
  guideSaved: boolean;
  guideError?: string;
}> {
  const parentId = params.parentId || 'root';
  const created = await createDriveFolder(params.folderName, parentId, true);
  const parentPrefix = params.parentPath || 'マイドライブ';
  const fullPath = `${parentPrefix} / ${created.name}`;
  const result = await selectDriveSyncFolder({
    id: created.id,
    name: created.name,
    path: fullPath,
  });
  return {
    folder: created,
    settings: result.settings,
    guideSaved: result.guideSaved,
    guideError: result.guideError,
  };
}

/**
 * 現在指定中の Google ドライブフォルダへ指示用 MD (AI_AGENT_GUIDE.md) を保存・最新化する
 */
export async function saveAgentGuideToDriveFolder(): Promise<{
  success: boolean;
  folderPath?: string;
  error?: string;
}> {
  const store = useGoogleDriveSyncStore.getState();
  store.setActivity('uploading');
  store.setLastStatusMessage(`${DRIVE_FILES.GUIDE_MD} を Google ドライブへ保存中...`);

  try {
    const current = await loadDriveSyncSettings();
    const folderName = current.folderName || 'TreNote_AI_Sync';
    const folderId = await ensureDriveFolder(folderName, current.folderId, true);
    const resolvedPath = current.folderPath || `マイドライブ / ${folderName}`;

    await ensureGuideAndTemplateInFolder(folderId, true, {
      folderPath: resolvedPath,
      overwriteGuide: true,
    });

    const tokenInfo = await getDriveAccessToken({ interactive: false }).catch(() => ({
      accessToken: null,
      email: undefined,
    }));

    await saveDriveSyncSettings({
      folderId,
      folderName,
      folderPath: resolvedPath,
      ...(tokenInfo.email ? { connectedEmail: tokenInfo.email } : {}),
      lastError: undefined,
    });

    store.setLastStatusMessage(`${resolvedPath} に ${DRIVE_FILES.GUIDE_MD} を保存しました`);
    return { success: true, folderPath: resolvedPath };
  } catch (error: any) {
    if (error instanceof DriveAuthCancelledError) {
      store.setLastStatusMessage('指示MD保存をキャンセルしました');
      return { success: false };
    }
    const msg = error?.message || `${DRIVE_FILES.GUIDE_MD} の保存に失敗しました`;
    await saveDriveSyncSettings({ lastError: msg });
    store.setLastStatusMessage(`指示MD保存エラー: ${msg}`);
    return { success: false, error: msg };
  } finally {
    useGoogleDriveSyncStore.getState().setActivity('idle');
  }
}

const AGENT_GUIDE_VERSION = '2.3.106-snapshot-sync';
const AGENT_GUIDE_VERSION_KEY = 'google_drive_agent_guide_version';

async function ensureGuideAndTemplateInFolder(
  folderId: string,
  interactive: boolean,
  options?: {
    folderPath?: string;
    overwriteGuide?: boolean;
    cachedGuideFileId?: string;
    cachedProposalsFileId?: string;
  }
): Promise<{ guideFileId?: string; proposalsFileId?: string }> {
  // ガイドの版が変わった場合は自動で上書きする（提案ファイルは未処理提案保護のため上書きしない）
  let guideOutdated = false;
  try {
    guideOutdated = (await getSettingValue(AGENT_GUIDE_VERSION_KEY)) !== AGENT_GUIDE_VERSION;
  } catch {
    guideOutdated = false;
  }

  let guideFileId = options?.cachedGuideFileId;
  if (!guideFileId || options?.overwriteGuide || guideOutdated) {
    const existingGuide = await findFileInFolder(folderId, DRIVE_FILES.GUIDE_MD, interactive);
    if (!existingGuide || options?.overwriteGuide || guideOutdated) {
      const savedGuide = await upsertTextFileInFolder({
        folderId,
        fileName: DRIVE_FILES.GUIDE_MD,
        content: buildAgentGuideMarkdown(options?.folderPath),
        mimeType: 'text/markdown',
        existingFileId: existingGuide?.id ?? guideFileId,
        interactive,
      });
      guideFileId = savedGuide.id;
      await saveSetting(AGENT_GUIDE_VERSION_KEY, AGENT_GUIDE_VERSION).catch(() => {});
    } else {
      guideFileId = existingGuide.id;
    }
  }

  let proposalsFileId = options?.cachedProposalsFileId;
  if (!proposalsFileId) {
    const existingProposals = await findFileInFolder(
      folderId,
      DRIVE_FILES.PROPOSALS_JSON,
      interactive
    );
    if (!existingProposals) {
      const savedProposals = await upsertTextFileInFolder({
        folderId,
        fileName: DRIVE_FILES.PROPOSALS_JSON,
        content: JSON.stringify(buildInitialProposalTemplate(), null, 2),
        mimeType: 'application/json',
        interactive,
      });
      proposalsFileId = savedProposals.id;
    } else {
      proposalsFileId = existingProposals.id;
    }
  }

  return { guideFileId, proposalsFileId };
}

async function performSingleUpload(options?: {
  interactive?: boolean;
  bypassRestorePause?: boolean;
  reason?: string;
  force?: boolean;
}): Promise<{ success: boolean; error?: string; skippedReason?: string }> {
  const interactive = !!options?.interactive;
  const force = !!options?.force;
  const reason = options?.reason || 'manual_or_auto';
  const store = useGoogleDriveSyncStore.getState();

  const settings = await loadDriveSyncSettings();
  if (!settings.enabled && !interactive) {
    return { success: false, skippedReason: 'disabled' };
  }
  if (!interactive && (isAuthorizingDriveNow || !settings.connectedEmail)) {
    return {
      success: false,
      skippedReason: isAuthorizingDriveNow ? 'auth_in_progress' : 'not_connected',
    };
  }

  if (!options?.bypassRestorePause) {
    const pauseState = await loadRestorePauseState();
    if (pauseState?.paused) {
      return {
        success: false,
        skippedReason: 'restore_paused',
        error: 'バックアップ復元後の保護モード中のため自動アップロードを停止しています',
      };
    }
  }

  // 実行時点で必要な最新リビジョンを記録し、生成中に新しい変更が来ても消えないようにする
  const targetRevision = Math.max(inMemorySourceRevision, settings.sourceRevision ?? 0);

  const tokenCheck = await getDriveAccessToken({ interactive });
  if (tokenCheck.cancelled) {
    return { success: false, skippedReason: 'cancelled' };
  }
  if (!tokenCheck.accessToken) {
    if (!interactive && settings.enabled && settings.autoUpload && (hasPendingUploadChanges || settings.pendingUpload)) {
      const nextRetryCount = (settings.retryCount ?? 0) + 1;
      const delayMs = isAuthLikeError(tokenCheck.error)
        ? AUTH_RETRY_DELAY_MS
        : Math.min(RETRY_BASE_DELAY_MS * Math.pow(2, nextRetryCount - 1), RETRY_MAX_DELAY_MS);
      const nextRetryAt = new Date(Date.now() + delayMs).toISOString();
      await mutateDriveSyncSettings((curr) => ({
        pendingUpload: true,
        pendingUploadReason: curr.pendingUploadReason || reason,
        pendingUploadSince: curr.pendingUploadSince || new Date().toISOString(),
        retryCount: nextRetryCount,
        nextRetryAt,
        lastError: tokenCheck.error,
      }));
      scheduleRetryTimer(delayMs, reason);
    } else if (interactive) {
      await saveDriveSyncSettings({ lastError: tokenCheck.error });
    }
    return { success: false, error: tokenCheck.error };
  }

  store.setActivity('uploading');
  store.setLastStatusMessage('Googleドライブへ記録をアップロード中...');

  try {
    const targetFolderName = settings.folderName || 'TreNote_AI_Sync';
    const folderId = await ensureDriveFolder(
      targetFolderName,
      settings.folderId,
      interactive
    );
    const folderChanged = Boolean(settings.folderId && folderId !== settings.folderId);
    const resolvedFolderPath =
      settings.folderId && folderId === settings.folderId && settings.folderPath
        ? settings.folderPath
        : `マイドライブ / ${targetFolderName}`;

    const cachedIds = await ensureGuideAndTemplateInFolder(folderId, interactive, {
      folderPath: resolvedFolderPath,
      overwriteGuide: reason === 'initial_connect',
      cachedGuideFileId: folderChanged ? undefined : settings.guideMdFileId,
      cachedProposalsFileId: folderChanged ? undefined : settings.proposalsJsonFileId,
    });

    const effectiveSettings = folderChanged
      ? await mutateDriveSyncSettings(() => ({
          folderId,
          folderName: targetFolderName,
          folderPath: resolvedFolderPath,
          guideMdFileId: cachedIds.guideFileId,
          proposalsJsonFileId: cachedIds.proposalsFileId,
          recordsJsonFileId: undefined,
          summaryMdFileId: undefined,
          recordsJsonUploadedSnapshotId: undefined,
          recordsJsonUploadedRevision: undefined,
          summaryMdUploadedSnapshotId: undefined,
          summaryMdUploadedRevision: undefined,
          lastContentHash: undefined,
          lastSnapshotId: undefined,
          lastSnapshotExportedAt: undefined,
          lastSnapshotRevision: undefined,
        }))
      : settings;

    const nowDate = new Date();
    let bundle = await buildDriveExportBundle({
      now: nowDate,
      sourceRevision: targetRevision,
    });

    const needSummary = effectiveSettings.includeMarkdownSummary;
    const isSameContentAsLast =
      !folderChanged &&
      Boolean(effectiveSettings.lastSnapshotId) &&
      bundle.contentHash === effectiveSettings.lastContentHash;

    let shouldUploadJson = true;
    let shouldUploadSummary = needSummary;

    if (isSameContentAsLast) {
      const jsonAlreadySynced =
        !force &&
        effectiveSettings.recordsJsonUploadedSnapshotId === effectiveSettings.lastSnapshotId &&
        Boolean(effectiveSettings.recordsJsonFileId);
      const summaryAlreadySynced =
        !needSummary ||
        (!force &&
          effectiveSettings.summaryMdUploadedSnapshotId === effectiveSettings.lastSnapshotId &&
          Boolean(effectiveSettings.summaryMdFileId));

      if (jsonAlreadySynced && summaryAlreadySynced) {
        const latestRevNow = Math.max(inMemorySourceRevision, effectiveSettings.sourceRevision ?? 0);
        const noNewerEdits = latestRevNow <= targetRevision;
        if (noNewerEdits) {
          hasPendingUploadChanges = false;
        }
        await mutateDriveSyncSettings((curr) => ({
          folderId,
          folderName: targetFolderName,
          folderPath: resolvedFolderPath,
          connectedEmail: tokenCheck.email || curr.connectedEmail,
          guideMdFileId: cachedIds.guideFileId ?? curr.guideMdFileId,
          proposalsJsonFileId: cachedIds.proposalsFileId ?? curr.proposalsJsonFileId,
          lastGeneratedDate: bundle.snapshotDate,
          lastError: undefined,
          retryCount: 0,
          nextRetryAt: undefined,
          ...(noNewerEdits && (curr.sourceRevision ?? 0) <= targetRevision
            ? {
                pendingUpload: false,
                pendingUploadReason: undefined,
                pendingUploadSince: undefined,
              }
            : {}),
        }));
        store.setLastStatusMessage('Googleドライブの記録は最新です');
        return { success: true, skippedReason: 'unchanged' };
      }

      // 片側ファイルのみ遅延・失敗していた場合は、前回スナップショットのメタ情報を再利用して整合させる
      shouldUploadJson = !jsonAlreadySynced;
      shouldUploadSummary = needSummary && !summaryAlreadySynced;
      bundle = await buildDriveExportBundle({
        now: nowDate,
        exportedAt: effectiveSettings.lastSnapshotExportedAt || bundle.exportedAt,
        sourceRevision: effectiveSettings.lastSnapshotRevision ?? targetRevision,
        snapshotIdOverride: effectiveSettings.lastSnapshotId,
      });
    }

    // 新しいスナップショットの場合、先にメタデータを永続化せずファイルごとの成功後に記録する
    let jsonFileId = folderChanged ? undefined : effectiveSettings.recordsJsonFileId;
    let summaryFileId = folderChanged ? undefined : effectiveSettings.summaryMdFileId;

    if (shouldUploadJson) {
      const jsonMeta = await upsertTextFileInFolder({
        folderId,
        fileName: DRIVE_FILES.RECORDS_JSON,
        content: bundle.jsonContent,
        mimeType: 'application/json',
        existingFileId: jsonFileId,
        interactive,
      });
      jsonFileId = jsonMeta.id;

      // 片側（JSON）のみ成功した直後にスナップショット情報を永続化し、MD失敗時の追随回復を可能にする
      await mutateDriveSyncSettings((curr) => ({
        folderId,
        folderName: targetFolderName,
        folderPath: resolvedFolderPath,
        connectedEmail: tokenCheck.email || curr.connectedEmail,
        guideMdFileId: cachedIds.guideFileId ?? curr.guideMdFileId,
        proposalsJsonFileId: cachedIds.proposalsFileId ?? curr.proposalsJsonFileId,
        recordsJsonFileId: jsonMeta.id,
        recordsJsonUploadedSnapshotId: bundle.snapshotId,
        recordsJsonUploadedRevision: bundle.sourceRevision,
        lastContentHash: bundle.contentHash,
        lastSnapshotId: bundle.snapshotId,
        lastSnapshotExportedAt: bundle.exportedAt,
        lastSnapshotRevision: bundle.sourceRevision,
        lastGeneratedDate: bundle.snapshotDate,
        // MDも必要な場合はまだ pendingUpload を維持する
        pendingUpload: shouldUploadSummary ? true : curr.pendingUpload,
      }));
    }

    if (shouldUploadSummary) {
      const mdMeta = await upsertTextFileInFolder({
        folderId,
        fileName: DRIVE_FILES.SUMMARY_MD,
        content: bundle.markdownSummary,
        mimeType: 'text/markdown',
        existingFileId: summaryFileId,
        interactive,
      });
      summaryFileId = mdMeta.id;

      await mutateDriveSyncSettings((curr) => ({
        folderId,
        folderName: targetFolderName,
        folderPath: resolvedFolderPath,
        connectedEmail: tokenCheck.email || curr.connectedEmail,
        guideMdFileId: cachedIds.guideFileId ?? curr.guideMdFileId,
        proposalsJsonFileId: cachedIds.proposalsFileId ?? curr.proposalsJsonFileId,
        summaryMdFileId: mdMeta.id,
        summaryMdUploadedSnapshotId: bundle.snapshotId,
        summaryMdUploadedRevision: bundle.sourceRevision,
        lastContentHash: bundle.contentHash,
        lastSnapshotId: bundle.snapshotId,
        lastSnapshotExportedAt: bundle.exportedAt,
        lastSnapshotRevision: bundle.sourceRevision,
        lastGeneratedDate: bundle.snapshotDate,
      }));
    }

    const nowIso = new Date().toISOString();
    const afterSettings = await loadDriveSyncSettings();
    const latestRevNow = Math.max(inMemorySourceRevision, afterSettings.sourceRevision ?? 0);
    const jsonMatches = afterSettings.recordsJsonUploadedSnapshotId === bundle.snapshotId;
    const summaryMatches =
      !needSummary || afterSettings.summaryMdUploadedSnapshotId === bundle.snapshotId;
    const fullyComplete = jsonMatches && summaryMatches && latestRevNow <= targetRevision;

    if (fullyComplete) {
      hasPendingUploadChanges = false;
    }

    await mutateDriveSyncSettings((curr) => ({
      folderId,
      folderName: targetFolderName,
      folderPath: resolvedFolderPath,
      connectedEmail: tokenCheck.email || curr.connectedEmail,
      guideMdFileId: cachedIds.guideFileId ?? curr.guideMdFileId,
      proposalsJsonFileId: cachedIds.proposalsFileId ?? curr.proposalsJsonFileId,
      recordsJsonFileId: jsonFileId ?? curr.recordsJsonFileId,
      summaryMdFileId: summaryFileId ?? curr.summaryMdFileId,
      lastUploadAt: nowIso,
      lastGeneratedDate: bundle.snapshotDate,
      lastError: undefined,
      retryCount: 0,
      nextRetryAt: undefined,
      ...(fullyComplete && (curr.sourceRevision ?? 0) <= targetRevision
        ? {
            pendingUpload: false,
            pendingUploadReason: undefined,
            pendingUploadSince: undefined,
          }
        : {}),
    }));

    store.setLastStatusMessage('Googleドライブへの記録アップロードが完了しました');
    return { success: true };
  } catch (error: any) {
    if (error instanceof DriveAuthCancelledError) {
      store.setLastStatusMessage('アップロードをキャンセルしました');
      return { success: false, skippedReason: 'cancelled' };
    }
    const msg = error?.message || 'アップロードに失敗しました';
    const currentAfterErr = await loadDriveSyncSettings();
    const nextRetryCount = (currentAfterErr.retryCount ?? 0) + 1;
    const delayMs = isAuthLikeError(msg)
      ? AUTH_RETRY_DELAY_MS
      : Math.min(RETRY_BASE_DELAY_MS * Math.pow(2, nextRetryCount - 1), RETRY_MAX_DELAY_MS);
    const nextRetryAt = new Date(Date.now() + delayMs).toISOString();

    hasPendingUploadChanges = true;
    await mutateDriveSyncSettings((curr) => ({
      lastError: msg,
      pendingUpload: true,
      pendingUploadReason: curr.pendingUploadReason || reason,
      pendingUploadSince: curr.pendingUploadSince || new Date().toISOString(),
      retryCount: nextRetryCount,
      nextRetryAt,
    }));
    if (settings.enabled && settings.autoUpload && !options?.bypassRestorePause) {
      scheduleRetryTimer(delayMs, reason);
    }
    store.setLastStatusMessage(`アップロードエラー: ${msg}`);
    return { success: false, error: msg };
  } finally {
    useGoogleDriveSyncStore.getState().setActivity('idle');
  }
}

/**
 * アプリ記録（JSON / Markdownサマリー）を Google Drive へアップロードする（直列実行・追従保証付き）
 */
export async function uploadAppRecordsToDrive(options?: {
  interactive?: boolean;
  bypassRestorePause?: boolean;
  reason?: string;
  force?: boolean;
  waitForInFlight?: boolean;
}): Promise<{ success: boolean; error?: string; skippedReason?: string }> {
  if (inFlightUploadPromise) {
    // 実行中に新たな要求が来た場合は上書きキューへ残し、完了後に最新状態で追従アップロードする
    queuedFollowUpUpload = {
      interactive: Boolean(queuedFollowUpUpload?.interactive || options?.interactive),
      bypassRestorePause: Boolean(
        queuedFollowUpUpload?.bypassRestorePause || options?.bypassRestorePause
      ),
      reason: options?.reason || queuedFollowUpUpload?.reason || 'follow_up',
      force: Boolean(queuedFollowUpUpload?.force || options?.force),
    };
    if (options?.waitForInFlight) {
      await inFlightUploadPromise;
      if (queuedFollowUpUpload) {
        const nextReq = queuedFollowUpUpload;
        queuedFollowUpUpload = null;
        return await uploadAppRecordsToDrive({ ...nextReq, waitForInFlight: true });
      }
    }
    return { success: false, skippedReason: 'already_uploading' };
  }

  const runPromise = (async () => {
    let result = await performSingleUpload(options);
    while (queuedFollowUpUpload) {
      const nextReq = queuedFollowUpUpload;
      queuedFollowUpUpload = null;
      // 失敗直後の無限ループを防ぐため、直前が失敗かつ非強制ならタイマー再試行へ委ねる
      if (!result.success && !nextReq.force && !nextReq.interactive) {
        break;
      }
      result = await performSingleUpload(nextReq);
    }
    return result;
  })();

  inFlightUploadPromise = runPromise;
  try {
    return await runPromise;
  } finally {
    if (inFlightUploadPromise === runPromise) {
      inFlightUploadPromise = null;
    }
  }
}

/**
 * バックアップ復元後の保護モードを解除して再開する
 */
export async function resolveRestorePause(
  action: 'upload_now' | 'resume_without_upload'
): Promise<{ success: boolean; error?: string }> {
  await clearRestorePauseFlagFile();
  if (action === 'upload_now') {
    return await uploadAppRecordsToDrive({
      interactive: true,
      bypassRestorePause: true,
      reason: 'restore_override_upload',
    });
  }
  useGoogleDriveSyncStore
    .getState()
    .setLastStatusMessage('保護モードを解除し、今後の変更から自動アップロードを再開します');
  return { success: true };
}

/**
 * AI提案 (ai_agent_proposals.json) を Google Drive からチェックし、設定に応じて自動反映または確認待ちにする
 */
export async function checkDriveForProposals(options?: {
  interactive?: boolean;
  force?: boolean;
  reason?: string;
}): Promise<{
  status: 'applied' | 'pending_confirm' | 'no_update' | 'skipped' | 'error';
  summary?: string;
  error?: string;
}> {
  const interactive = !!options?.interactive;
  const force = !!options?.force;
  const store = useGoogleDriveSyncStore.getState();

  if (isDownloadingNow) {
    return { status: 'skipped' };
  }

  const nowMs = Date.now();
  if (!force && nowMs - lastAutoCheckTimestamp < MIN_AUTO_CHECK_INTERVAL_MS) {
    return { status: 'skipped' };
  }

  const settings = await loadDriveSyncSettings();
  if (!settings.enabled && !interactive) {
    return { status: 'skipped' };
  }
  if (!interactive && (isAuthorizingDriveNow || !settings.connectedEmail)) {
    return { status: 'skipped' };
  }
  if (!force && !settings.autoDownload) {
    return { status: 'skipped' };
  }

  const tokenCheck = await getDriveAccessToken({ interactive });
  if (tokenCheck.cancelled) {
    return { status: 'skipped' };
  }
  if (!tokenCheck.accessToken) {
    if (interactive) {
      await saveDriveSyncSettings({ lastError: tokenCheck.error });
    }
    return { status: 'error', error: tokenCheck.error };
  }

  isDownloadingNow = true;
  lastAutoCheckTimestamp = nowMs;
  store.setActivity('downloading');

  try {
    const targetFolderName = settings.folderName || 'TreNote_AI_Sync';
    const folderId = await ensureDriveFolder(
      targetFolderName,
      settings.folderId,
      interactive
    );
    const resolvedFolderPath =
      settings.folderId && folderId === settings.folderId && settings.folderPath
        ? settings.folderPath
        : `マイドライブ / ${targetFolderName}`;

    const fileMeta = await findFileInFolder(folderId, DRIVE_FILES.PROPOSALS_JSON, interactive);
    const nowIso = new Date().toISOString();

    if (!fileMeta) {
      await ensureGuideAndTemplateInFolder(folderId, interactive, {
        folderPath: resolvedFolderPath,
        overwriteGuide: options?.reason === 'initial_connect',
      });
      await saveDriveSyncSettings({
        folderId,
        folderName: targetFolderName,
        folderPath: resolvedFolderPath,
        lastDownloadAt: nowIso,
        lastError: undefined,
      });
      return { status: 'no_update' };
    }

    const rawText = await downloadTextFileById(fileMeta.id, interactive);
    const payload = parseProposalsJson(rawText);

    await saveDriveSyncSettings({
      folderId,
      folderName: targetFolderName,
      folderPath: resolvedFolderPath,
      connectedEmail: tokenCheck.email || settings.connectedEmail,
      lastDownloadAt: nowIso,
      lastError: undefined,
    });

    if (!payload || !isNewPendingProposal(payload, settings)) {
      return { status: 'no_update' };
    }

    const { counts, previewSummary } = summarizeProposal(payload);
    const pending: PendingDriveProposal = {
      fileId: fileMeta.id,
      fileName: fileMeta.name,
      detectedAt: nowIso,
      payload,
      counts,
      previewSummary,
    };

    if (settings.applyMode === 'auto') {
      const res = await applyPendingProposalObject(pending, interactive);
      return { status: 'applied', summary: res.summary };
    } else {
      store.setPendingProposal(pending);
      store.setLastStatusMessage(`新しいAI提案を検出: ${previewSummary}`);
      return { status: 'pending_confirm', summary: previewSummary };
    }
  } catch (error: any) {
    if (error instanceof DriveAuthCancelledError) {
      if (interactive) {
        store.setLastStatusMessage('読み込みをキャンセルしました');
      }
      return { status: 'skipped' };
    }
    const msg = error?.message || '提案ファイルの読み込みに失敗しました';
    await saveDriveSyncSettings({ lastError: msg });
    if (interactive) {
      store.setLastStatusMessage(`読み込みエラー: ${msg}`);
    }
    return { status: 'error', error: msg };
  } finally {
    isDownloadingNow = false;
    useGoogleDriveSyncStore.getState().setActivity('idle');
  }
}

async function updateProposalStatusOnDrive(
  pending: PendingDriveProposal,
  newStatus: 'applied' | 'ignored',
  interactive: boolean
): Promise<void> {
  if (!pending.fileId) return;
  try {
    const settings = await loadDriveSyncSettings();
    const folderId =
      settings.folderId ||
      (await ensureDriveFolder(settings.folderName || 'TreNote_AI_Sync', undefined, interactive));

    const updatedPayload: AiAgentProposalsPayload = {
      ...pending.payload,
      status: newStatus,
      appliedAt: new Date().toISOString(),
    };

    await upsertTextFileInFolder({
      folderId,
      fileName: pending.fileName || DRIVE_FILES.PROPOSALS_JSON,
      content: JSON.stringify(updatedPayload, null, 2),
      mimeType: 'application/json',
      existingFileId: pending.fileId,
      interactive,
    });
  } catch (err) {
    // 外部作成した別オーナーファイル等に書き込み権限がない場合はローカル適用記録のみで十分
    console.warn('[GoogleDriveSync] Could not update proposal status back to Drive:', err);
  }
}

async function applyPendingProposalObject(
  pending: PendingDriveProposal,
  interactive: boolean
): Promise<{ summary: string }> {
  const store = useGoogleDriveSyncStore.getState();
  store.setActivity('applying');

  try {
    const result = await applyAiAgentProposalToApp(pending.payload);

    store.setAdvices(result.advices);
    store.setAppliedHistory(result.appliedHistory);
    store.setPendingProposal(null);
    store.bumpAppliedRevision();

    const updatedSettings = await saveDriveSyncSettings({
      lastAppliedProposalId: pending.payload.proposalId,
      lastAppliedUpdatedAt: pending.payload.updatedAt,
      lastError: undefined,
    });

    // 提案適用によるDB変更を即座に永続dirty化し、status: applied 書き戻しより先に要約/JSONを更新する
    const pause = await loadRestorePauseState();
    const shouldUploadAfterApply =
      updatedSettings.enabled &&
      updatedSettings.autoUpload &&
      Boolean(updatedSettings.connectedEmail) &&
      !pause?.paused;

    if (shouldUploadAfterApply) {
      await persistDirtyUploadState('post_proposal_apply');
      if (uploadDebounceTimer) {
        clearTimeout(uploadDebounceTimer);
        uploadDebounceTimer = null;
        debounceWindowStartedAt = null;
      }
      const uploadRes = await uploadAppRecordsToDrive({
        interactive,
        reason: 'post_proposal_apply',
        waitForInFlight: true,
      });

      if (
        uploadRes.success ||
        uploadRes.skippedReason === 'disabled' ||
        uploadRes.skippedReason === 'not_connected' ||
        uploadRes.skippedReason === 'restore_paused'
      ) {
        await updateProposalStatusOnDrive(pending, 'applied', interactive);
      } else {
        // 一時エラー時は pendingUpload を保持したまま、status: applied の先行書き戻しを保留する
        store.setLastStatusMessage(
          `AI提案を反映しました（Drive要約・JSON更新は自動再試行待ち）: ${result.summary}`
        );
        return { summary: result.summary };
      }
    } else {
      await updateProposalStatusOnDrive(pending, 'applied', interactive);
    }

    store.setLastStatusMessage(`AI提案を反映しました: ${result.summary}`);
    return { summary: result.summary };
  } finally {
    useGoogleDriveSyncStore.getState().setActivity('idle');
  }
}

/**
 * 確認待ちの AI 提案をユーザー承認後に反映する
 */
export async function approvePendingProposal(): Promise<{
  success: boolean;
  summary?: string;
  error?: string;
}> {
  const pending = useGoogleDriveSyncStore.getState().pendingProposal;
  if (!pending) {
    return { success: false, error: '反映待ちのAI提案がありません' };
  }

  try {
    const res = await applyPendingProposalObject(pending, true);
    return { success: true, summary: res.summary };
  } catch (error: any) {
    return { success: false, error: error?.message || 'AI提案の反映に失敗しました' };
  }
}

/**
 * 確認待ちの AI 提案を見送る
 */
export async function dismissPendingProposal(
  markIgnoredOnDrive: boolean = true
): Promise<void> {
  const store = useGoogleDriveSyncStore.getState();
  const pending = store.pendingProposal;
  if (!pending) return;

  store.setPendingProposal(null);
  await saveDriveSyncSettings({
    lastAppliedProposalId: pending.payload.proposalId,
    lastAppliedUpdatedAt: pending.payload.updatedAt,
  });

  if (markIgnoredOnDrive && pending.fileId) {
    await updateProposalStatusOnDrive(pending, 'ignored', false);
  }
  store.setLastStatusMessage('今回のAI提案をスキップしました');
}

/**
 * フォールバック用：テキスト（クリップボード貼付等）から直接 JSON 提案を読み込む
 */
export async function importProposalsFromText(
  rawText: string,
  options?: { forceApply?: boolean; fileName?: string }
): Promise<{
  status: 'applied' | 'pending_confirm' | 'error';
  summary?: string;
  error?: string;
}> {
  try {
    const payload = parseProposalsJson(rawText);
    if (!payload) {
      return { status: 'error', error: 'JSONの内容が空です' };
    }

    const { counts, previewSummary } = summarizeProposal(payload);
    const pending: PendingDriveProposal = {
      fileName: options?.fileName || 'pasted_proposal.json',
      detectedAt: new Date().toISOString(),
      payload,
      counts,
      previewSummary,
    };

    const settings = await loadDriveSyncSettings();
    if (options?.forceApply || settings.applyMode === 'auto') {
      const res = await applyPendingProposalObject(pending, true);
      return { status: 'applied', summary: res.summary };
    } else {
      useGoogleDriveSyncStore.getState().setPendingProposal(pending);
      return { status: 'pending_confirm', summary: previewSummary };
    }
  } catch (error: any) {
    return { status: 'error', error: error?.message || 'JSONの解析に失敗しました' };
  }
}

/**
 * フォールバック用：端末内またはGoogleドライブドキュメントピッカーから直接 JSON ファイルを読み込む
 */
export async function importProposalsFromLocalFile(options?: {
  forceApply?: boolean;
}): Promise<{
  status: 'applied' | 'pending_confirm' | 'cancelled' | 'error';
  summary?: string;
  error?: string;
}> {
  try {
    const pick = await DocumentPicker.getDocumentAsync({
      type: ['application/json', 'text/plain', '*/*'],
      copyToCacheDirectory: true,
    });

    if (pick.canceled || !pick.assets || pick.assets.length === 0) {
      return { status: 'cancelled' };
    }

    const asset = pick.assets[0];
    const text = await FileSystem.readAsStringAsync(asset.uri);
    return await importProposalsFromText(text, {
      forceApply: options?.forceApply,
      fileName: asset.name || 'local_proposal.json',
    });
  } catch (error: any) {
    return { status: 'error', error: error?.message || 'JSONファイルの読み込みに失敗しました' };
  }
}

export function scheduleDebouncedDriveUpload(
  reason: string,
  delayMs: number = DEFAULT_UPLOAD_DEBOUNCE_MS
): void {
  const settings = useGoogleDriveSyncStore.getState().settings;
  const pause = useGoogleDriveSyncStore.getState().restorePause;

  // 起動直後でまだ設定ロード前なら、リビジョンだけ進めてロード完了後の回復に委ねる
  if (!settingsLoadedOnce) {
    hasPendingUploadChanges = true;
    inMemorySourceRevision += 1;
    pendingReasonInMemory = reason;
    return;
  }

  if (
    !settings.enabled ||
    !settings.autoUpload ||
    !settings.connectedEmail ||
    pause?.paused
  ) {
    return;
  }

  // 即座に永続dirtyフラグを更新（プロセス終了・オフライン時でも更新要求を失わない）
  void persistDirtyUploadState(reason);

  const nowMs = Date.now();
  if (debounceWindowStartedAt === null) {
    debounceWindowStartedAt = nowMs;
  }
  const elapsedMs = nowMs - debounceWindowStartedAt;
  const remainingMaxWaitMs = Math.max(0, MAX_UPLOAD_WAIT_MS - elapsedMs);
  const effectiveDelayMs = Math.min(Math.max(0, delayMs), remainingMaxWaitMs);

  if (uploadDebounceTimer) {
    clearTimeout(uploadDebounceTimer);
  }
  uploadDebounceTimer = setTimeout(() => {
    uploadDebounceTimer = null;
    debounceWindowStartedAt = null;
    if (!hasPendingUploadChanges && !useGoogleDriveSyncStore.getState().settings.pendingUpload) {
      return;
    }
    uploadAppRecordsToDrive({
      interactive: false,
      reason: pendingReasonInMemory || reason,
    }).catch((err) => {
      console.warn('[GoogleDriveSync] Debounced upload failed:', err);
    });
  }, effectiveDelayMs);
}

export async function ensureFreshDriveUploadImpl(
  reason: string = 'foreground',
  options?: { bypassBackoff?: boolean }
): Promise<void> {
  const settings = await loadDriveSyncSettings();
  const pause = await loadRestorePauseState();
  if (
    !settings.enabled ||
    !settings.autoUpload ||
    !settings.connectedEmail ||
    pause?.paused
  ) {
    return;
  }

  const todayISO = toLocalDateISO(new Date());
  const isDirty = hasPendingUploadChanges || Boolean(settings.pendingUpload);
  const isDateRollover = Boolean(settings.lastGeneratedDate && settings.lastGeneratedDate !== todayISO);
  const isSnapshotMismatch = Boolean(
    settings.lastSnapshotId &&
      (settings.recordsJsonUploadedSnapshotId !== settings.lastSnapshotId ||
        (settings.includeMarkdownSummary &&
          settings.summaryMdUploadedSnapshotId !== settings.lastSnapshotId))
  );
  const isNeverUploaded = !settings.lastSnapshotId;

  if (!isDirty && !isDateRollover && !isSnapshotMismatch && !isNeverUploaded) {
    return;
  }

  if (
    !options?.bypassBackoff &&
    settings.nextRetryAt &&
    Date.parse(settings.nextRetryAt) > Date.now()
  ) {
    return;
  }

  if (uploadDebounceTimer) {
    clearTimeout(uploadDebounceTimer);
    uploadDebounceTimer = null;
    debounceWindowStartedAt = null;
  }

  const effectiveReason = isDateRollover && !isDirty ? 'date_rollover' : isSnapshotMismatch && !isDirty ? 'consistency_repair' : reason;
  await uploadAppRecordsToDrive({
    interactive: false,
    reason: effectiveReason,
    waitForInFlight: false,
  });
}

export async function flushPendingDriveUploadImpl(reason: string = 'background'): Promise<void> {
  const settings = await loadDriveSyncSettings();
  const pause = await loadRestorePauseState();
  if (
    !settings.enabled ||
    !settings.autoUpload ||
    !settings.connectedEmail ||
    pause?.paused
  ) {
    return;
  }
  const isMismatch = Boolean(
    settings.lastSnapshotId &&
      (settings.recordsJsonUploadedSnapshotId !== settings.lastSnapshotId ||
        (settings.includeMarkdownSummary &&
          settings.summaryMdUploadedSnapshotId !== settings.lastSnapshotId))
  );
  if (!hasPendingUploadChanges && !settings.pendingUpload && !isMismatch && !inFlightUploadPromise) {
    return;
  }
  if (uploadDebounceTimer) {
    clearTimeout(uploadDebounceTimer);
    uploadDebounceTimer = null;
    debounceWindowStartedAt = null;
  }
  await uploadAppRecordsToDrive({
    interactive: false,
    reason,
    waitForInFlight: true,
  });
}

// 循環参照なしでトリガーから呼び出せるよう登録する
registerDriveSyncHandlers({
  triggerDebounced: scheduleDebouncedDriveUpload,
  flushPending: flushPendingDriveUploadImpl,
  ensureFresh: ensureFreshDriveUploadImpl,
  disconnectDrive: disconnectGoogleDriveAccount,
});

export {
  loadAppliedHistory,
  loadSavedAdvices,
} from './googleDrive/driveProposalApplier';
export {
  ensureFreshDriveUpload,
  flushPendingDriveUpload,
} from './googleDrive/driveSyncTrigger';
