import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { format } from 'date-fns';
import { getDB, getSettings, saveSetting, loadFullWorkoutData, getWaterLogs } from '../db/database';
import i18n, { translateExercise, translateStance } from '../i18n';
import { DailyHealthData, formatHealthDataToMarkdown } from './healthService';
import { useSettingsStore } from '../store/settingsStore';

export type ObsidianExportMode = 'dedicated' | 'append' | 'individual';

export interface ObsidianSettings {
  enabled: boolean;
  vaultUri: string;
  vaultFolderName: string;
  exportMode: ObsidianExportMode;
  syncOnLaunch: boolean;
  scheduleTime: string; // e.g. "22:00"
  exportWorkouts: boolean;
  exportExercises: boolean;
  exportWater: boolean;
  exportTime: boolean;
  exportHabits: boolean;
  exportRoutines: boolean;
  exportHealth: boolean;
  exportNutrition: boolean;
  exportBodyComposition: boolean;
  folderWorkouts: string;
  folderExercises: string;
  folderWater: string;
  folderTime: string;
  folderHabits: string;
  folderRoutines: string;
  folderDaily: string;
  folderHealth: string;
  folderNutrition: string;
  lastSyncTimestamp: number;
  lastSyncStatus: 'idle' | 'success' | 'error';
  lastSyncError: string | null;
}

const DEFAULT_SETTINGS: ObsidianSettings = {
  enabled: false,
  vaultUri: '',
  vaultFolderName: 'TreNote',
  exportMode: 'dedicated',
  syncOnLaunch: true,
  scheduleTime: '22:00',
  exportWorkouts: true,
  exportExercises: true,
  exportWater: true,
  exportTime: true,
  exportHabits: true,
  exportRoutines: true,
  exportHealth: true,
  exportNutrition: true,
  exportBodyComposition: true,
  folderWorkouts: 'Workouts',
  folderExercises: 'Exercises',
  folderWater: 'Water',
  folderTime: 'Time',
  folderHabits: 'Habits',
  folderRoutines: 'Routines',
  folderDaily: 'Daily',
  folderHealth: 'Health',
  folderNutrition: 'Nutrition',
  lastSyncTimestamp: 0,
  lastSyncStatus: 'idle',
  lastSyncError: null,
};

/**
 * DBからObsidian連携設定を読み込む
 */
export const getObsidianSettings = async (): Promise<ObsidianSettings> => {
  try {
    const dbSettings = await getSettings();
    return {
      enabled: dbSettings['obsidian_export_enabled'] === '1',
      vaultUri: dbSettings['obsidian_vault_uri'] || '',
      vaultFolderName: dbSettings['obsidian_vault_folder'] || 'TreNote',
      exportMode: (dbSettings['obsidian_export_mode'] as ObsidianExportMode) || 'dedicated',
      syncOnLaunch: dbSettings['obsidian_sync_on_launch'] !== '0', // デフォルト true
      scheduleTime: dbSettings['obsidian_schedule_time'] || '22:00',
      exportWorkouts: dbSettings['obsidian_export_workouts'] !== '0',
      exportExercises: dbSettings['obsidian_export_exercises'] !== '0',
      exportWater: dbSettings['obsidian_export_water'] !== '0',
      exportTime: dbSettings['obsidian_export_time'] !== '0',
      exportHabits: dbSettings['obsidian_export_habits'] !== '0',
      exportRoutines: dbSettings['obsidian_export_routines'] !== '0',
      exportHealth: dbSettings['obsidian_export_health'] !== '0',
      exportNutrition: dbSettings['obsidian_export_nutrition'] !== '0',
      exportBodyComposition: dbSettings['obsidian_export_body_composition'] !== '0',
      folderWorkouts: dbSettings['obsidian_folder_workouts'] ?? 'Workouts',
      folderExercises: dbSettings['obsidian_folder_exercises'] ?? 'Exercises',
      folderWater: dbSettings['obsidian_folder_water'] ?? 'Water',
      folderTime: dbSettings['obsidian_folder_time'] ?? 'Time',
      folderHabits: dbSettings['obsidian_folder_habits'] ?? 'Habits',
      folderRoutines: dbSettings['obsidian_folder_routines'] ?? 'Routines',
      folderDaily: dbSettings['obsidian_folder_daily'] ?? 'Daily',
      folderHealth: dbSettings['obsidian_folder_health'] ?? 'Health',
      folderNutrition: dbSettings['obsidian_folder_nutrition'] ?? 'Nutrition',
      lastSyncTimestamp: parseInt(dbSettings['obsidian_last_sync_timestamp'] || '0', 10),
      lastSyncStatus: (dbSettings['obsidian_last_sync_status'] as 'idle' | 'success' | 'error') || 'idle',
      lastSyncError: dbSettings['obsidian_last_sync_error'] || null,
    };
  } catch (e) {
    console.warn('Failed to load obsidian settings:', e);
    return DEFAULT_SETTINGS;
  }
};

/**
 * Obsidian連携設定を保存する
 */
export const saveObsidianSettings = async (settings: Partial<ObsidianSettings>): Promise<void> => {
  try {
    if (settings.enabled !== undefined) await saveSetting('obsidian_export_enabled', settings.enabled ? '1' : '0');
    if (settings.vaultUri !== undefined) await saveSetting('obsidian_vault_uri', settings.vaultUri);
    if (settings.vaultFolderName !== undefined) await saveSetting('obsidian_vault_folder', settings.vaultFolderName);
    if (settings.exportMode !== undefined) await saveSetting('obsidian_export_mode', settings.exportMode);
    if (settings.syncOnLaunch !== undefined) await saveSetting('obsidian_sync_on_launch', settings.syncOnLaunch ? '1' : '0');
    if (settings.scheduleTime !== undefined) await saveSetting('obsidian_schedule_time', settings.scheduleTime);
    if (settings.exportWorkouts !== undefined) await saveSetting('obsidian_export_workouts', settings.exportWorkouts ? '1' : '0');
    if (settings.exportExercises !== undefined) await saveSetting('obsidian_export_exercises', settings.exportExercises ? '1' : '0');
    if (settings.exportWater !== undefined) await saveSetting('obsidian_export_water', settings.exportWater ? '1' : '0');
    if (settings.exportTime !== undefined) await saveSetting('obsidian_export_time', settings.exportTime ? '1' : '0');
    if (settings.exportHabits !== undefined) await saveSetting('obsidian_export_habits', settings.exportHabits ? '1' : '0');
    if (settings.exportRoutines !== undefined) await saveSetting('obsidian_export_routines', settings.exportRoutines ? '1' : '0');
    if (settings.exportHealth !== undefined) await saveSetting('obsidian_export_health', settings.exportHealth ? '1' : '0');
    if (settings.exportNutrition !== undefined) await saveSetting('obsidian_export_nutrition', settings.exportNutrition ? '1' : '0');
    if (settings.exportBodyComposition !== undefined) {
      await saveSetting('obsidian_export_body_composition', settings.exportBodyComposition ? '1' : '0');
    }
    if (settings.folderWorkouts !== undefined) await saveSetting('obsidian_folder_workouts', settings.folderWorkouts);
    if (settings.folderExercises !== undefined) await saveSetting('obsidian_folder_exercises', settings.folderExercises);
    if (settings.folderWater !== undefined) await saveSetting('obsidian_folder_water', settings.folderWater);
    if (settings.folderTime !== undefined) await saveSetting('obsidian_folder_time', settings.folderTime);
    if (settings.folderHabits !== undefined) await saveSetting('obsidian_folder_habits', settings.folderHabits);
    if (settings.folderRoutines !== undefined) await saveSetting('obsidian_folder_routines', settings.folderRoutines);
    if (settings.folderDaily !== undefined) await saveSetting('obsidian_folder_daily', settings.folderDaily);
    if (settings.folderHealth !== undefined) await saveSetting('obsidian_folder_health', settings.folderHealth);
    if (settings.folderNutrition !== undefined) await saveSetting('obsidian_folder_nutrition', settings.folderNutrition);
    if (settings.lastSyncTimestamp !== undefined) await saveSetting('obsidian_last_sync_timestamp', settings.lastSyncTimestamp.toString());
    if (settings.lastSyncStatus !== undefined) await saveSetting('obsidian_last_sync_status', settings.lastSyncStatus);
    if (settings.lastSyncError !== undefined) await saveSetting('obsidian_last_sync_error', settings.lastSyncError || '');
  } catch (e) {
    console.error('Failed to save obsidian settings:', e);
  }
};

const isAndroidPlatform = (): boolean => Platform.OS === 'android';

export type ObsidianSyncTrigger = 'launch' | 'foreground' | 'manual';

export type ObsidianSyncOutcome = 'success' | 'no_data' | 'skipped' | 'error';

export interface ObsidianSyncResult {
  status: ObsidianSyncOutcome;
  error?: string;
}

interface VaultWriteResult {
  ok: boolean;
  skipped?: boolean;
  error?: string;
}

interface InternalVaultWriteResult extends VaultWriteResult {
  canFallback?: boolean;
}

let obsidianOpChain: Promise<void> = Promise.resolve();
let activeDirectoryCache: Map<string, Map<string, string>> | null = null;

/**
 * Obsidian SAF 操作を直列化し、実行中のみ有効なディレクトリキャッシュを提供する排他ロック
 */
const runWithObsidianLock = async <T>(task: () => Promise<T>): Promise<T> => {
  let release!: () => void;
  const next = new Promise<void>((resolve) => {
    release = resolve;
  });
  const prev = obsidianOpChain;
  obsidianOpChain = prev.then(
    () => next,
    () => next
  );
  await prev;
  activeDirectoryCache = new Map();
  try {
    return await task();
  } finally {
    activeDirectoryCache = null;
    release();
  }
};

const normalizeFileKey = (name: string): string => name.trim().normalize('NFC').toLowerCase();

const normalizeNewlines = (text: string): string => text.replace(/\r\n/g, '\n');

const stripAiProfileUpdatedLine = (text: string): string =>
  normalizeNewlines(text).replace(/^updated:.*$/m, 'updated:');

const escapeRegExp = (str: string): string => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Android SAF createFileAsync が同名回避で付与する連番重複 ("name (1).md" 等) を判定
 */
const isNumberedDuplicateFileName = (expectedFileName: string, actualFileName: string): boolean => {
  const expectedKey = normalizeFileKey(expectedFileName);
  const actualKey = normalizeFileKey(actualFileName);
  if (!expectedKey || !actualKey || actualKey === expectedKey) return false;
  const dotIdx = expectedKey.lastIndexOf('.');
  const stem = dotIdx > 0 ? expectedKey.slice(0, dotIdx) : expectedKey;
  const ext = dotIdx > 0 ? expectedKey.slice(dotIdx) : '';
  const pattern = new RegExp(`^${escapeRegExp(stem)}\\s*\\(\\d+\\)${escapeRegExp(ext)}$`);
  return pattern.test(actualKey);
};

const deleteEmptyDuplicateFile = async (uri: string): Promise<void> => {
  try {
    await FileSystem.deleteAsync(uri, { idempotent: true });
  } catch (e) {
    console.warn(`Failed to delete numbered duplicate file: ${uri}`, e);
  }
};

const readDirectoryMap = async (dirUri: string): Promise<Map<string, string>> => {
  if (activeDirectoryCache) {
    const cached = activeDirectoryCache.get(dirUri);
    if (cached) return cached;
  }
  const files = await FileSystem.StorageAccessFramework.readDirectoryAsync(dirUri);
  const map = new Map<string, string>();
  for (const fUri of files) {
    const key = normalizeFileKey(getBasenameFromUri(fUri));
    if (key && !map.has(key)) {
      map.set(key, fUri);
    }
  }
  if (activeDirectoryCache) {
    activeDirectoryCache.set(dirUri, map);
  }
  return map;
};

const setCachedDirectoryEntry = (dirUri: string, name: string, entryUri: string): void => {
  if (!activeDirectoryCache) return;
  let map = activeDirectoryCache.get(dirUri);
  if (!map) {
    map = new Map<string, string>();
    activeDirectoryCache.set(dirUri, map);
  }
  const key = normalizeFileKey(name);
  if (key) {
    map.set(key, entryUri);
  }
};

const formatVaultWriteError = (err: unknown): string => {
  const raw = err instanceof Error ? err.message : String(err || '');
  const lower = raw.toLowerCase();
  if (
    lower.includes('permission') ||
    lower.includes('security') ||
    lower.includes('eacces') ||
    lower.includes('no longer valid') ||
    lower.includes('not found') ||
    lower.includes('enoent')
  ) {
    return `保存先フォルダへのアクセスに失敗しました（権限が失効している可能性があります）。保存先フォルダを再選択してください。${raw ? ` (${raw})` : ''}`;
  }
  return raw || '保存先フォルダへの書き込みに失敗しました。保存先フォルダを再選択してください。';
};

const recordObsidianSyncError = async (err: unknown): Promise<string> => {
  const errMsg = formatVaultWriteError(err);
  await saveObsidianSettings({
    lastSyncStatus: 'error',
    lastSyncError: errMsg,
  });
  return errMsg;
};

export interface ParsedScheduleTime {
  hours: number;
  minutes: number;
  formatted: string;
  isValid: boolean;
}

const FOREGROUND_SYNC_THROTTLE_MS = 30 * 60 * 1000;

/**
 * 定刻スケジュール文字列 ("HH:MM") を厳密にパースする（"00:xx" を正しく 0 時として扱う）
 */
export const parseScheduleTime = (scheduleTime: string | null | undefined): ParsedScheduleTime => {
  const raw = (scheduleTime ?? '').trim();
  const match = raw.match(/^(\d{1,2}):(\d{2})$/);
  if (match) {
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    if (
      Number.isInteger(hours) &&
      Number.isInteger(minutes) &&
      hours >= 0 &&
      hours <= 23 &&
      minutes >= 0 &&
      minutes <= 59
    ) {
      return {
        hours,
        minutes,
        formatted: `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`,
        isValid: true,
      };
    }
  }
  return { hours: 22, minutes: 0, formatted: '22:00', isValid: false };
};

/**
 * ライフログ自動同期を実行すべきか判定する純粋関数
 */
export const shouldRunScheduledObsidianSync = (
  settings: Pick<ObsidianSettings, 'enabled' | 'vaultUri' | 'syncOnLaunch' | 'scheduleTime' | 'lastSyncTimestamp'>,
  now: Date = new Date(),
  options?: { force?: boolean; trigger?: ObsidianSyncTrigger }
): boolean => {
  if (!settings.enabled || !settings.vaultUri) return false;
  if (options?.force || options?.trigger === 'manual') return true;

  const lastSyncTs = Number.isFinite(settings.lastSyncTimestamp) ? settings.lastSyncTimestamp : 0;
  const trigger: ObsidianSyncTrigger = options?.trigger ?? 'launch';

  if (settings.syncOnLaunch) {
    if (trigger === 'foreground' && lastSyncTs > 0) {
      const todayStr = format(now, 'yyyy-MM-dd');
      const lastSyncDateStr = format(new Date(lastSyncTs), 'yyyy-MM-dd');
      if (todayStr === lastSyncDateStr && now.getTime() - lastSyncTs < FOREGROUND_SYNC_THROTTLE_MS) {
        return false;
      }
    }
    return true;
  }

  const { hours, minutes } = parseScheduleTime(settings.scheduleTime);
  const schedTime = new Date(now);
  schedTime.setHours(hours, minutes, 0, 0);

  // 設定時刻未到達の場合はスキップ
  if (now.getTime() < schedTime.getTime()) {
    return false;
  }

  // 本日の設定時刻以降に既に同期済みの場合はスキップ
  if (lastSyncTs >= schedTime.getTime()) {
    return false;
  }

  return true;
};

/**
 * Android StorageAccessFramework でフォルダ選択権限をリクエスト
 */
export const requestVaultDirectoryPermission = async (): Promise<string | null> => {
  if (!isAndroidPlatform()) return null;
  try {
    const permissions = await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
    if (permissions.granted) {
      const uri = permissions.directoryUri;
      await saveObsidianSettings({ vaultUri: uri, enabled: true });
      return uri;
    }
  } catch (e) {
    console.error('Failed to request directory permissions:', e);
  }
  return null;
};

/**
 * SAF URI からデコード済みの純粋なファイル名（basename）を取り出すヘルパー
 */
const getBasenameFromUri = (uri: string): string => {
  if (!uri) return '';
  try {
    const decoded = decodeURIComponent(uri);
    const clean = decoded.split('?')[0];
    const trimmed = clean.endsWith('/') ? clean.slice(0, -1) : clean;
    const lastSlash = trimmed.lastIndexOf('/');
    let name = lastSlash !== -1 ? trimmed.substring(lastSlash + 1) : trimmed;
    const lastColon = name.lastIndexOf(':');
    if (lastColon !== -1) {
      name = name.substring(lastColon + 1);
    }
    return name;
  } catch (_) {
    return uri;
  }
};

/**
 * Vaultルート内の指定サブフォルダURIを取得、無ければ自動作成してそのURIを返す
 */
export const getOrCreateSubfolderUri = async (
  parentUri: string,
  folderName: string
): Promise<string> => {
  if (!parentUri) return '';
  const cleanName = (folderName || '').trim().replace(/[\/\\?%*:|"<>]/g, '');
  if (!cleanName) return parentUri;

  try {
    const dirMap = await readDirectoryMap(parentUri);
    const existingUri = dirMap.get(normalizeFileKey(cleanName));
    if (existingUri) {
      return existingUri;
    }
    // 存在しない場合は新規作成
    const newDirectoryUri = await FileSystem.StorageAccessFramework.makeDirectoryAsync(parentUri, cleanName);
    setCachedDirectoryEntry(parentUri, getBasenameFromUri(newDirectoryUri) || cleanName, newDirectoryUri);
    setCachedDirectoryEntry(parentUri, cleanName, newDirectoryUri);
    return newDirectoryUri;
  } catch (e) {
    console.error(`Failed to get or create subfolder '${folderName}':`, e);
    return parentUri;
  }
};

/**
 * サブフォルダURIを厳密に取得・作成する（失敗時は親フォルダへフォールバックせず例外を送出）
 */
const ensureStrictSubfolderUri = async (
  parentUri: string,
  folderName: string
): Promise<string> => {
  if (!parentUri) {
    throw new Error('保存先フォルダが設定されていません。保存先フォルダを選択してください。');
  }
  const cleanName = (folderName || '').trim().replace(/[\/\\?%*:|"<>]/g, '');
  if (!cleanName) return parentUri;

  const dirMap = await readDirectoryMap(parentUri);
  const existingUri = dirMap.get(normalizeFileKey(cleanName));
  if (existingUri) {
    return existingUri;
  }
  const newDirectoryUri = await FileSystem.StorageAccessFramework.makeDirectoryAsync(parentUri, cleanName);
  setCachedDirectoryEntry(parentUri, getBasenameFromUri(newDirectoryUri) || cleanName, newDirectoryUri);
  setCachedDirectoryEntry(parentUri, cleanName, newDirectoryUri);
  return newDirectoryUri;
};

/**
 * 日別ノート保存用の YYYY/MM サブフォルダURIを取得・作成する
 */
export const getDateSubfolderUri = async (
  categoryFolderUri: string,
  dateStr: string
): Promise<string> => {
  if (!categoryFolderUri) return '';
  const iso = normalizeToDateISO(dateStr) || (dateStr || '').trim();
  const match = iso.match(/^(\d{4})-(\d{2})-\d{2}$/);
  if (!match) {
    return categoryFolderUri;
  }
  const [, year, month] = match;
  const yearUri = await ensureStrictSubfolderUri(categoryFolderUri, year);
  return await ensureStrictSubfolderUri(yearUri, month);
};

/**
 * Vaultルート配下のベース親フォルダ（デフォルト: TreNote）のURIを取得、無ければ自動作成して返す
 * vaultFolderName が空文字列または未設定の場合は Vault ルートURIをそのまま返す
 */
export const getBaseFolderUri = async (settings: ObsidianSettings): Promise<string> => {
  if (!settings.vaultUri) return '';
  const folderName = (settings.vaultFolderName ?? 'TreNote').trim();
  if (!folderName) {
    return settings.vaultUri;
  }
  return await getOrCreateSubfolderUri(settings.vaultUri, folderName);
};

/**
 * ディレクトリ内にファイルを書き出し・追記し、差分スキップ・重複検知・失敗理由返却を行う内部ヘルパー
 */
const writeOrAppendFileToVaultResult = async (
  parentUri: string,
  fileName: string,
  content: string,
  appendMode: boolean = false,
  fallbackVaultUri?: string,
  options?: { contentComparator?: (existing: string, next: string) => boolean }
): Promise<VaultWriteResult> => {
  if (!parentUri) {
    return {
      ok: false,
      error: '保存先フォルダが設定されていません。保存先フォルダを選択してください。',
    };
  }

  const expectedKey = normalizeFileKey(fileName);
  const isSameContent = (existing: string, next: string): boolean =>
    options?.contentComparator
      ? options.contentComparator(existing, next)
      : normalizeNewlines(existing) === normalizeNewlines(next);

  const tryWrite = async (targetUri: string): Promise<InternalVaultWriteResult> => {
    let targetFileUri: string | null = null;
    try {
      const dirMap = await readDirectoryMap(targetUri);
      targetFileUri = dirMap.get(expectedKey) ?? null;

      if (targetFileUri) {
        const existingContent = await FileSystem.StorageAccessFramework.readAsStringAsync(targetFileUri);
        let nextContent = content;
        if (appendMode) {
          const sectionHeader = '## 🏋️ TreNote Log';
          if (existingContent.includes(sectionHeader)) {
            const parts = existingContent.split(sectionHeader);
            nextContent = parts[0].trimEnd() + '\n\n' + content;
          } else {
            nextContent = existingContent.trimEnd() + '\n\n' + content;
          }
        }
        if (isSameContent(existingContent, nextContent)) {
          return { ok: true, skipped: true };
        }
        await FileSystem.StorageAccessFramework.writeAsStringAsync(targetFileUri, nextContent);
        return { ok: true, skipped: false };
      }

      const createdUri = await FileSystem.StorageAccessFramework.createFileAsync(targetUri, fileName, 'text/markdown');
      const actualName = getBasenameFromUri(createdUri);
      if (isNumberedDuplicateFileName(fileName, actualName)) {
        await deleteEmptyDuplicateFile(createdUri);
        const msg = `同名ファイル「${fileName}」の重複作成（${actualName}）を検知したため書き込みを中止しました。同期ソフトや既存ファイルを確認してください。`;
        console.warn(msg);
        return { ok: false, error: msg, canFallback: false };
      }

      await FileSystem.StorageAccessFramework.writeAsStringAsync(createdUri, content);
      setCachedDirectoryEntry(targetUri, actualName || fileName, createdUri);
      if (actualName && normalizeFileKey(actualName) !== expectedKey) {
        setCachedDirectoryEntry(targetUri, fileName, createdUri);
      }
      return { ok: true, skipped: false };
    } catch (e) {
      console.warn(`Write attempt failed for targetUri: ${targetUri}, file: ${fileName}:`, e);
      // 既存ファイル発見後の読み書き失敗は、Vaultルートへの重複複製を防ぐためフォールバックしない
      return {
        ok: false,
        error: formatVaultWriteError(e),
        canFallback: targetFileUri === null,
      };
    }
  };

  // 1. 指定のターゲットフォルダで書き出しを試行
  const firstResult = await tryWrite(parentUri);
  if (firstResult.ok || firstResult.canFallback === false) {
    return { ok: firstResult.ok, skipped: firstResult.skipped, error: firstResult.error };
  }

  // 2. フォルダアクセス等で失敗した場合のみ、Vault ルート URI へフォールバック保存を再試行
  if (fallbackVaultUri && fallbackVaultUri !== parentUri) {
    console.warn(`Fallback writing file ${fileName} directly to Vault root: ${fallbackVaultUri}`);
    const fallbackResult = await tryWrite(fallbackVaultUri);
    return { ok: fallbackResult.ok, skipped: fallbackResult.skipped, error: fallbackResult.error };
  }

  return { ok: firstResult.ok, skipped: firstResult.skipped, error: firstResult.error };
};

/**
 * 既存ノートの指定セクションをマージ更新（同内容スキップ・重複検知付き）
 */
const writeOrMergeSectionFileResult = async (
  folderUri: string,
  fileName: string,
  sectionHeader: string,
  newSectionContent: string
): Promise<VaultWriteResult> => {
  const expectedKey = normalizeFileKey(fileName);
  try {
    const dirMap = await readDirectoryMap(folderUri);
    const targetFileUri = dirMap.get(expectedKey) ?? null;

    if (targetFileUri) {
      const existingText = await FileSystem.StorageAccessFramework.readAsStringAsync(targetFileUri);
      const updatedText = mergeSectionText(existingText, sectionHeader, newSectionContent);
      if (normalizeNewlines(existingText) === normalizeNewlines(updatedText)) {
        return { ok: true, skipped: true };
      }
      await FileSystem.StorageAccessFramework.writeAsStringAsync(targetFileUri, updatedText);
      return { ok: true, skipped: false };
    }

    const createdUri = await FileSystem.StorageAccessFramework.createFileAsync(folderUri, fileName, 'text/markdown');
    const actualName = getBasenameFromUri(createdUri);
    if (isNumberedDuplicateFileName(fileName, actualName)) {
      await deleteEmptyDuplicateFile(createdUri);
      const msg = `同名ファイル「${fileName}」の重複作成（${actualName}）を検知したため書き込みを中止しました。同期ソフトや既存ファイルを確認してください。`;
      console.warn(msg);
      return { ok: false, error: msg };
    }

    await FileSystem.StorageAccessFramework.writeAsStringAsync(createdUri, newSectionContent);
    setCachedDirectoryEntry(folderUri, actualName || fileName, createdUri);
    if (actualName && normalizeFileKey(actualName) !== expectedKey) {
      setCachedDirectoryEntry(folderUri, fileName, createdUri);
    }
    return { ok: true, skipped: false };
  } catch (e) {
    return { ok: false, error: formatVaultWriteError(e) };
  }
};

/**
 * ディレクトリ内にファイルを書き出し・追記する内部ヘルパー (失敗時のフォールバック保護機能付き)
 */
const writeOrAppendFileToVault = async (
  parentUri: string,
  fileName: string,
  content: string,
  appendMode: boolean = false,
  fallbackVaultUri?: string
): Promise<boolean> => {
  const result = await writeOrAppendFileToVaultResult(
    parentUri,
    fileName,
    content,
    appendMode,
    fallbackVaultUri
  );
  return result.ok;
};

/**
 * 筋トレ詳細ノート用の Markdown を生成 (オプションで同日のライフログも付与)
 */
export {
  DayLifelogData,
  ExerciseHistoryItem,
  ExerciseNoteData,
  formatSecondsToReadable,
  normalizeToDateISO,
  buildWorkoutObsidianNoteName,
  formatWorkoutToObsidianMarkdown,
  formatDailyLogToObsidianMarkdown,
  formatBodyCompositionMeasurementLines,
  fetchDayLifelogData,
  formatExerciseToObsidianMarkdown,
  formatRoutineToObsidianMarkdown,
} from './obsidian/obsidianFormatter';
import {
  DayLifelogData,
  ExerciseHistoryItem,
  ExerciseNoteData,
  formatSecondsToReadable,
  normalizeToDateISO,
  buildWorkoutObsidianNoteName,
  formatWorkoutToObsidianMarkdown,
  formatDailyLogToObsidianMarkdown,
  formatBodyCompositionMeasurementLines,
  fetchDayLifelogData,
  formatExerciseToObsidianMarkdown,
  formatRoutineToObsidianMarkdown,
} from './obsidian/obsidianFormatter';


const exportExerciseNoteToVaultResult = async (
  exerciseId: number,
  exerciseName: string,
  exerciseFolderUri: string,
  vaultUri?: string
): Promise<VaultWriteResult> => {
  try {
    const conn = getDB();
    const exInfo = await conn.getFirstAsync<{ name: string; muscle_group: string; equipment: string }>(
      'SELECT name, muscle_group, equipment FROM exercises WHERE id = ?',
      [exerciseId]
    );

    const rows = await conn.getAllAsync<{
      start_time: string;
      set_number: number;
      weight: number;
      reps: number;
      rpe: number;
      stance: string;
      work_seconds: number;
      rest_seconds: number;
    }>(
      `SELECT w.start_time, ws.set_number, ws.weight, ws.reps, ws.rpe, ws.stance, ws.work_seconds, ws.rest_seconds
       FROM workout_sets ws
       JOIN workout_exercises we ON ws.workout_exercise_id = we.id
       JOIN workouts w ON we.workout_id = w.id
       WHERE we.exercise_id = ?
       ORDER BY w.start_time DESC, ws.set_number ASC`,
      [exerciseId]
    );

    const history: ExerciseHistoryItem[] = rows.map((r) => ({
      date: normalizeToDateISO(r.start_time) || r.start_time,
      set_number: r.set_number,
      weight: r.weight,
      reps: r.reps,
      rpe: r.rpe,
      stance: r.stance,
      work_seconds: r.work_seconds,
      rest_seconds: r.rest_seconds,
    }));

    if (!history || history.length === 0) {
      // 記録が存在しない種目は出力スキップ
      return { ok: true, skipped: true };
    }

    const exData: ExerciseNoteData = {
      name: exInfo?.name || exerciseName,
      muscle_group: exInfo?.muscle_group,
      equipment: exInfo?.equipment,
      history,
    };

    const md = formatExerciseToObsidianMarkdown(exData);
    const cleanFileName = `${(translateExercise(exData.name)).replace(/[\/\\?%*:|"<>]/g, '_')}.md`;
    return await writeOrAppendFileToVaultResult(exerciseFolderUri, cleanFileName, md, false, vaultUri);
  } catch (e) {
    console.error(`Failed to export exercise note for ${exerciseName}:`, e);
    return { ok: false, error: formatVaultWriteError(e) };
  }
};

/**
 * 特定種目のノートを生成・更新してVaultの種目フォルダに書き出す
 */
export const exportExerciseNoteToVault = async (
  exerciseId: number,
  exerciseName: string,
  exerciseFolderUri: string,
  vaultUri?: string
): Promise<boolean> => {
  const res = await exportExerciseNoteToVaultResult(exerciseId, exerciseName, exerciseFolderUri, vaultUri);
  return res.ok;
};

const exportAllRoutinesToVaultResult = async (
  routineFolderUri: string,
  vaultUri?: string
): Promise<{ ok: boolean; writtenCount: number; skippedCount: number; failCount: number; error?: string }> => {
  try {
    const conn = getDB();
    const row = await conn.getFirstAsync<{ value: string }>(
      "SELECT value FROM settings WHERE key = 'routine_tracker_data'"
    );
    if (!row || !row.value) return { ok: true, writtenCount: 0, skippedCount: 0, failCount: 0 };

    let routines: any[] = [];
    try {
      routines = JSON.parse(row.value);
    } catch (e) {
      console.warn('Failed to parse routine_tracker_data in exportAllRoutinesToVault:', e);
      return { ok: true, writtenCount: 0, skippedCount: 0, failCount: 0 };
    }

    if (!Array.isArray(routines) || routines.length === 0) {
      return { ok: true, writtenCount: 0, skippedCount: 0, failCount: 0 };
    }

    let writtenCount = 0;
    let skippedCount = 0;
    let failCount = 0;
    let lastError: string | undefined;

    for (const r of routines) {
      if (r.hidden) continue; // 非表示のルーティンは除外
      const md = formatRoutineToObsidianMarkdown(r);
      const fileName = `${(r.name || 'routine').replace(/[\/\\?%*:|"<>]/g, '_')}.md`;
      const res = await writeOrAppendFileToVaultResult(routineFolderUri, fileName, md, false, vaultUri);
      if (res.ok) {
        if (res.skipped) skippedCount++;
        else writtenCount++;
      } else {
        failCount++;
        if (res.error) lastError = res.error;
      }
    }
    return { ok: failCount === 0, writtenCount, skippedCount, failCount, error: lastError };
  } catch (e) {
    console.error('Failed to export routines to Vault:', e);
    return { ok: false, writtenCount: 0, skippedCount: 0, failCount: 1, error: formatVaultWriteError(e) };
  }
};

/**
 * 登録されている全ルーティン（ルーティン管理機能）を Vault のルーティンフォルダへ書き出す
 */
export const exportAllRoutinesToVault = async (routineFolderUri: string, vaultUri?: string): Promise<boolean> => {
  const res = await exportAllRoutinesToVaultResult(routineFolderUri, vaultUri);
  return res.ok;
};

const collectHealthDatesFromMap = (dirMap: Map<string, string>, dates: Set<string>): void => {
  for (const key of dirMap.keys()) {
    const match = key.match(/^(\d{4}-\d{2}-\d{2})_health\.md$/i);
    if (match) {
      dates.add(match[1]);
    }
  }
};

/**
 * Health フォルダに存在する日付セット (YYYY-MM-DD) を取得するヘルパー
 * 旧フラット配置 (Health/YYYY-MM-DD_health.md) と新階層配置 (Health/YYYY/MM/YYYY-MM-DD_health.md) の両方を検出
 */
const getExistingHealthDates = async (healthFolderUri: string): Promise<Set<string>> => {
  const dates = new Set<string>();
  if (!healthFolderUri) return dates;
  try {
    const rootMap = await readDirectoryMap(healthFolderUri);
    collectHealthDatesFromMap(rootMap, dates);

    for (const [entryKey, entryUri] of rootMap.entries()) {
      if (!/^\d{4}$/.test(entryKey)) continue;
      try {
        const yearMap = await readDirectoryMap(entryUri);
        for (const [monthKey, monthUri] of yearMap.entries()) {
          if (!/^(0[1-9]|1[0-2])$/.test(monthKey)) continue;
          try {
            const monthMap = await readDirectoryMap(monthUri);
            collectHealthDatesFromMap(monthMap, dates);
          } catch (monthErr) {
            console.warn(`Failed to read health month folder '${entryKey}/${monthKey}':`, monthErr);
          }
        }
      } catch (yearErr) {
        console.warn(`Failed to read health year folder '${entryKey}':`, yearErr);
      }
    }
  } catch (e) {
    console.warn('Failed to read health folder for embed check:', e);
  }
  return dates;
};

/**
 * 食事・栄養価ログの個別ノート Markdown を生成するヘルパー
 */
const formatNutritionLogMarkdown = (dateStr: string, mealLogs: any[]): string => {
  const totals = mealLogs.reduce(
    (acc, m) => ({
      calories: acc.calories + (Number(m.calories) || 0),
      protein: acc.protein + (Number(m.protein) || 0),
      fat: acc.fat + (Number(m.fat) || 0),
      carbs: acc.carbs + (Number(m.carbs) || 0),
      fiber: acc.fiber + (Number(m.fiber) || 0),
      sodium: acc.sodium + (Number(m.sodium) || 0),
    }),
    { calories: 0, protein: 0, fat: 0, carbs: 0, fiber: 0, sodium: 0 }
  );

  let md = `# 🍽️ 食事・栄養価ログ (${dateStr})\n\n`;
  md += `- **合計摂取カロリー**: ${Math.round(totals.calories)} kcal\n`;
  md += `- **タンパク質 (P)**: ${totals.protein.toFixed(1)} g\n`;
  md += `- **脂質 (F)**: ${totals.fat.toFixed(1)} g\n`;
  md += `- **炭水化物 (C)**: ${totals.carbs.toFixed(1)} g\n`;
  if (totals.fiber > 0) md += `- **食物繊維**: ${totals.fiber.toFixed(1)} g\n`;
  if (totals.sodium > 0) md += `- **塩分**: ${totals.sodium.toFixed(1)} g\n`;
  md += `\n| Time | Type | Menu | Calories | P | F | C |\n|---|---|---|---|---|---|---|\n`;

  mealLogs.forEach((m) => {
    const time = m.meal_time || '-';
    const type = m.meal_type || '-';
    const name = (m.name || '食事').replace(/\|/g, '\\|');
    const cal = Math.round(Number(m.calories) || 0);
    const p = (Number(m.protein) || 0).toFixed(1);
    const f = (Number(m.fat) || 0).toFixed(1);
    const c = (Number(m.carbs) || 0).toFixed(1);
    md += `| ${time} | ${type} | ${name} | ${cal} kcal | ${p}g | ${f}g | ${c}g |\n`;
  });

  return md;
};

/**
 * 筋トレ完了時に即時エクスポート
 */
export const exportWorkoutToObsidian = async (workoutId: number): Promise<boolean> => {
  if (!isAndroidPlatform()) return false;
  return await runWithObsidianLock(async () => {
    const settings = await getObsidianSettings();
    if (!settings.enabled || !settings.vaultUri) {
      return false;
    }

    try {
      const workoutData = await loadFullWorkoutData(workoutId);
      if (!workoutData) return false;

      const dateOnly = format(new Date(workoutData.start_time), 'yyyy-MM-dd');
      const dayData = await fetchDayLifelogData(dateOnly, settings);

      let success = false;

      // 保存先フォルダURIの解決
      const baseUri = await getBaseFolderUri(settings);
      const workoutsFolderUri = await getOrCreateSubfolderUri(baseUri, settings.folderWorkouts);
      const exercisesFolderUri = await getOrCreateSubfolderUri(baseUri, settings.folderExercises);
      const routinesFolderUri = await getOrCreateSubfolderUri(baseUri, settings.folderRoutines);
      const dailyFolderUri = await getOrCreateSubfolderUri(baseUri, settings.folderDaily);
      const healthFolderUri = settings.exportHealth ? await getOrCreateSubfolderUri(baseUri, settings.folderHealth) : '';
      const existingHealthDates = settings.exportHealth ? await getExistingHealthDates(healthFolderUri) : new Set<string>();

      const useWorkoutEmbeds = settings.exportWorkouts && settings.exportMode !== 'append';

      // 1. 個別筋トレノートのエクスポート (exportWorkouts が true かつ append 以外)
      if (useWorkoutEmbeds) {
        const workoutsMonthUri = await getDateSubfolderUri(workoutsFolderUri, dateOnly);
        const workoutMd = formatWorkoutToObsidianMarkdown(workoutData, dayData);
        const fileName = buildWorkoutObsidianNoteName(workoutData, true, dateOnly);
        success = await writeOrAppendFileToVault(workoutsMonthUri, fileName, workoutMd, false, settings.vaultUri);
      }

      // 2. 種目ノートのエクスポート (exportExercises が true)
      if (settings.exportExercises && workoutData.exercises && workoutData.exercises.length > 0) {
        for (const ex of workoutData.exercises) {
          await exportExerciseNoteToVaultResult(ex.exercise_id, ex.exercise_name || (ex as any).name, exercisesFolderUri, settings.vaultUri);
        }
      }

      // 3. ルーティンノートのエクスポート (exportRoutines が true)
      if (settings.exportRoutines) {
        await exportAllRoutinesToVaultResult(routinesFolderUri, settings.vaultUri);
      }

      // 4. 統合デイリーノートのエクスポート (筋トレ＋水分＋時間＋習慣＋栄養＋ヘルス)
      const dailyMd = formatDailyLogToObsidianMarkdown(
        dateOnly,
        dayData.workouts.length > 0 ? dayData.workouts : [workoutData],
        dayData.waterLogs,
        dayData.timeLogs,
        dayData.habitLogs,
        dayData.routineLogs,
        dayData.bodyCompositionLog,
        {
          useWorkoutEmbeds,
          mealLogs: dayData.mealLogs,
          includeHealthEmbed: settings.exportHealth && existingHealthDates.has(dateOnly),
        }
      );

      const dailyMonthUri = await getDateSubfolderUri(dailyFolderUri, dateOnly);
      const dailyFileName = settings.exportMode === 'append' ? `${dateOnly}.md` : `TreNote_${dateOnly}.md`;
      const dailyWriteResult = await writeOrAppendFileToVaultResult(
        dailyMonthUri,
        dailyFileName,
        dailyMd,
        settings.exportMode === 'append',
        settings.vaultUri
      );
      success = dailyWriteResult.ok;

      if (!success) {
        await recordObsidianSyncError(dailyWriteResult.error);
      }

      return success;
    } catch (e) {
      console.error('Failed to export workout to Obsidian:', e);
      await recordObsidianSyncError(e);
      return false;
    }
  });
};

/**
 * アプリ起動時およびスケジュール時刻到達時のライフログ自動同期（詳細結果付き）
 */
export const syncLifelogToObsidianWithResult = async (
  force: boolean = false,
  options?: { trigger?: ObsidianSyncTrigger }
): Promise<ObsidianSyncResult> => {
  if (!isAndroidPlatform()) return { status: 'skipped' };
  return await runWithObsidianLock(async () => {
    const settings = await getObsidianSettings();
    const now = new Date();
    if (!shouldRunScheduledObsidianSync(settings, now, { force, trigger: options?.trigger })) {
      return { status: 'skipped' };
    }

    const todayStr = format(now, 'yyyy-MM-dd');

    try {
      const dayData = await fetchDayLifelogData(todayStr, settings);

      const baseUri = await getBaseFolderUri(settings);
      const healthFolderUri = settings.exportHealth ? await getOrCreateSubfolderUri(baseUri, settings.folderHealth) : '';
      const existingHealthDates = settings.exportHealth ? await getExistingHealthDates(healthFolderUri) : new Set<string>();
      const hasHealthFile = settings.exportHealth && existingHealthDates.has(todayStr);

      const useWorkoutEmbeds = settings.exportWorkouts && settings.exportMode !== 'append';
      let hasAnyData = false;

      // ワークアウト個別詳細ノートの書き出し (埋め込み参照のリンク切れを防止)
      if (useWorkoutEmbeds && dayData.workouts.length > 0) {
        hasAnyData = true;
        const workoutsFolderUri = await getOrCreateSubfolderUri(baseUri, settings.folderWorkouts);
        const workoutsMonthUri = await getDateSubfolderUri(workoutsFolderUri, todayStr);
        for (const workoutData of dayData.workouts) {
          const workoutMd = formatWorkoutToObsidianMarkdown(workoutData, dayData);
          const fileName = buildWorkoutObsidianNoteName(workoutData, true, todayStr);
          await writeOrAppendFileToVault(workoutsMonthUri, fileName, workoutMd, false, settings.vaultUri);
        }
      }

      // 個別カテゴリフォルダへの保存 (水・時間・習慣)
      if (settings.exportWater && dayData.waterLogs.length > 0) {
        hasAnyData = true;
        const waterFolderUri = await getOrCreateSubfolderUri(baseUri, settings.folderWater);
        const waterMonthUri = await getDateSubfolderUri(waterFolderUri, todayStr);
        const totalWater = dayData.waterLogs.reduce((sum, item) => sum + (item.amount || 0), 0);
        let waterMd = `# 💧 水分補給ログ (${todayStr})\n\n- **合計**: ${totalWater} ml\n\n| Time | Amount | Caffeine |\n|---|---|---|\n`;
        dayData.waterLogs.forEach((item) => {
          const time = item.timestamp ? format(new Date(item.timestamp), 'HH:mm') : '-';
          waterMd += `| ${time} | ${item.amount} ml | ${item.caffeine || 0} mg |\n`;
        });
        await writeOrAppendFileToVault(waterMonthUri, `${todayStr}_water.md`, waterMd, false, settings.vaultUri);
      }

      if (settings.exportTime && dayData.timeLogs.length > 0) {
        hasAnyData = true;
        const timeFolderUri = await getOrCreateSubfolderUri(baseUri, settings.folderTime);
        const timeMonthUri = await getDateSubfolderUri(timeFolderUri, todayStr);
        const totalMins = dayData.timeLogs.reduce((sum, item) => sum + (item.duration_minutes != null ? item.duration_minutes : (item.duration_seconds ? Math.floor(item.duration_seconds / 60) : 0)), 0);
        let timeMd = `# ⏱ 時間管理ログ (${todayStr})\n\n- **総集中時間**: ${totalMins} 分\n\n| Activity | Duration | Notes |\n|---|---|---|\n`;
        dayData.timeLogs.forEach((item) => {
          const mins = item.duration_minutes != null ? item.duration_minutes : (item.duration_seconds ? Math.floor(item.duration_seconds / 60) : 0);
          const name = item.activity_name || item.category || item.name || '作業';
          timeMd += `| ${name} | ${mins} 分 | ${item.notes || '-'} |\n`;
        });
        await writeOrAppendFileToVault(timeMonthUri, `${todayStr}_time.md`, timeMd, false, settings.vaultUri);
      }

      if (settings.exportHabits && dayData.habitLogs.length > 0) {
        hasAnyData = true;
        const habitsFolderUri = await getOrCreateSubfolderUri(baseUri, settings.folderHabits);
        const habitsMonthUri = await getDateSubfolderUri(habitsFolderUri, todayStr);
        let habitMd = `# ✅ 習慣カウンターログ (${todayStr})\n\n| Habit | Count |\n|---|---|\n`;
        dayData.habitLogs.forEach((h) => {
          habitMd += `| ${h.name} | ${h.count} 回 |\n`;
        });
        await writeOrAppendFileToVault(habitsMonthUri, `${todayStr}_habits.md`, habitMd, false, settings.vaultUri);
      }

      if (settings.exportNutrition && dayData.mealLogs && dayData.mealLogs.length > 0) {
        hasAnyData = true;
        const nutritionFolderUri = await getOrCreateSubfolderUri(baseUri, settings.folderNutrition);
        const nutritionMonthUri = await getDateSubfolderUri(nutritionFolderUri, todayStr);
        const nutritionMd = formatNutritionLogMarkdown(todayStr, dayData.mealLogs);
        await writeOrAppendFileToVault(nutritionMonthUri, `${todayStr}_nutrition.md`, nutritionMd, false, settings.vaultUri);
      }

      if (dayData.workouts.length > 0 || (dayData.routineLogs && dayData.routineLogs.length > 0) || dayData.bodyCompositionLog || hasHealthFile) {
        hasAnyData = true;
      }

      if (!hasAnyData) {
        return { status: 'no_data' };
      }

      const dailyMd = formatDailyLogToObsidianMarkdown(
        todayStr,
        dayData.workouts,
        dayData.waterLogs,
        dayData.timeLogs,
        dayData.habitLogs,
        dayData.routineLogs,
        dayData.bodyCompositionLog,
        {
          useWorkoutEmbeds,
          mealLogs: dayData.mealLogs,
          includeHealthEmbed: hasHealthFile,
        }
      );

      const dailyFolderUri = await getOrCreateSubfolderUri(baseUri, settings.folderDaily);
      const dailyMonthUri = await getDateSubfolderUri(dailyFolderUri, todayStr);
      const fileName = settings.exportMode === 'append' ? `${todayStr}.md` : `TreNote_${todayStr}.md`;
      const writeResult = await writeOrAppendFileToVaultResult(
        dailyMonthUri,
        fileName,
        dailyMd,
        settings.exportMode === 'append',
        settings.vaultUri
      );

      if (writeResult.ok) {
        await saveObsidianSettings({
          lastSyncTimestamp: Date.now(),
          lastSyncStatus: 'success',
          lastSyncError: '',
        });
        return { status: 'success' };
      }

      const errMsg = await recordObsidianSyncError(writeResult.error);
      return { status: 'error', error: errMsg };
    } catch (e: unknown) {
      console.error('Failed to sync lifelog to Obsidian:', e);
      const errMsg = await recordObsidianSyncError(e);
      return { status: 'error', error: errMsg };
    }
  });
};

/**
 * アプリ起動時およびスケジュール時刻到達時のライフログ自動同期（既存互換boolean返却）
 */
export const syncLifelogToObsidian = async (
  force: boolean = false,
  options?: { trigger?: ObsidianSyncTrigger }
): Promise<boolean> => {
  const result = await syncLifelogToObsidianWithResult(force, options);
  return result.status === 'success';
};

/**
 * 全過去ログ（筋トレ・種目・水分・時間・習慣・ルーティン）の一括エクスポート
 */
export interface ObsidianExportResult {
  successCount: number;
  skippedCount: number;
  failCount: number;
  details: {
    dailyCount: number;
    workoutsCount: number;
    exercisesCount: number;
    waterCount: number;
    timeCount: number;
    habitsCount: number;
    routinesCount: number;
    nutritionCount: number;
  };
}

/**
 * 全過去ログ（筋トレ・種目・水分・時間・習慣・食事・ルーティン）の一括エクスポート
 */
export const exportAllDataToObsidian = async (): Promise<ObsidianExportResult> => {
  if (!isAndroidPlatform()) {
    throw new Error('Obsidian Vault 自動連携は Android 端末でのみ利用可能です。');
  }
  return await runWithObsidianLock(async () => {
    const settings = await getObsidianSettings();
    if (!settings.enabled || !settings.vaultUri) {
      throw new Error('Obsidian Vault が設定されていません。マイページでフォルダを選択してください。');
    }

    const conn = getDB();
    const datesSet = new Set<string>();

    const baseUri = await getBaseFolderUri(settings);
    const workoutsFolderUri = await getOrCreateSubfolderUri(baseUri, settings.folderWorkouts);
    const exercisesFolderUri = await getOrCreateSubfolderUri(baseUri, settings.folderExercises);
    const waterFolderUri = await getOrCreateSubfolderUri(baseUri, settings.folderWater);
    const timeFolderUri = await getOrCreateSubfolderUri(baseUri, settings.folderTime);
    const habitsFolderUri = await getOrCreateSubfolderUri(baseUri, settings.folderHabits);
    const routinesFolderUri = await getOrCreateSubfolderUri(baseUri, settings.folderRoutines);
    const nutritionFolderUri = settings.exportNutrition ? await getOrCreateSubfolderUri(baseUri, settings.folderNutrition) : '';
    const healthFolderUri = settings.exportHealth ? await getOrCreateSubfolderUri(baseUri, settings.folderHealth) : '';
    const dailyFolderUri = await getOrCreateSubfolderUri(baseUri, settings.folderDaily);
    const existingHealthDates = settings.exportHealth ? await getExistingHealthDates(healthFolderUri) : new Set<string>();

    if (settings.exportWorkouts) {
      const rows = await conn.getAllAsync<{ start_time: string }>('SELECT start_time FROM workouts WHERE start_time IS NOT NULL');
      rows.forEach((r) => {
        const dISO = normalizeToDateISO(r.start_time);
        if (dISO) datesSet.add(dISO);
      });
    }

    if (settings.exportWater) {
      const rows = await conn.getAllAsync<{ date: string; timestamp: number }>('SELECT date, timestamp FROM water_logs');
      rows.forEach((r) => {
        const dISO = normalizeToDateISO(r.date) || normalizeToDateISO(r.timestamp);
        if (dISO) datesSet.add(dISO);
      });
    }

    if (settings.exportTime) {
      const rows = await conn.getAllAsync<{ date: string; start_time: string }>('SELECT date, start_time FROM time_logs');
      rows.forEach((r) => {
        const dISO = normalizeToDateISO(r.date) || normalizeToDateISO(r.start_time);
        if (dISO) datesSet.add(dISO);
      });
    }

    if (settings.exportHabits) {
      const rows = await conn.getAllAsync<{ date: string; timestamp: number }>('SELECT date, timestamp FROM habit_logs');
      rows.forEach((r) => {
        const dISO = normalizeToDateISO(r.date) || normalizeToDateISO(r.timestamp);
        if (dISO) datesSet.add(dISO);
      });
    }

    if (settings.exportRoutines) {
      const row = await conn.getFirstAsync<{ value: string }>(
        "SELECT value FROM settings WHERE key = 'routine_tracker_data'"
      );
      if (row && row.value) {
        try {
          const routines = JSON.parse(row.value);
          if (Array.isArray(routines)) {
            routines.forEach((r: any) => {
              if (r.history && Array.isArray(r.history)) {
                r.history.forEach((h: any) => {
                  const dISO = normalizeToDateISO(h.timestamp);
                  if (dISO) datesSet.add(dISO);
                });
              }
            });
          }
        } catch (e) {
          console.warn('Failed to parse routine_tracker_data in exportAllDataToObsidian:', e);
        }
      }
    }

    if (settings.exportNutrition) {
      const rows = await conn.getAllAsync<{ date: string; created_at: number }>('SELECT date, created_at FROM meal_logs');
      rows.forEach((r) => {
        const dISO = normalizeToDateISO(r.date) || normalizeToDateISO(r.created_at);
        if (dISO) datesSet.add(dISO);
      });
    }

    if (settings.exportBodyComposition) {
      const bodyRows = await conn.getAllAsync<{ date: string }>('SELECT date FROM body_composition_logs');
      bodyRows.forEach((r) => {
        const dISO = normalizeToDateISO(r.date);
        if (dISO) datesSet.add(dISO);
      });
    }

    existingHealthDates.forEach((dISO) => datesSet.add(dISO));

    let dailyCount = 0;
    let workoutsCount = 0;
    let exercisesCount = 0;
    let waterCount = 0;
    let timeCount = 0;
    let habitsCount = 0;
    let routinesCount = 0;
    let nutritionCount = 0;
    let skippedCount = 0;
    let failCount = 0;
    let lastError: string | undefined;

    const recordResult = (res: VaultWriteResult, onWritten: () => void): void => {
      if (res.ok) {
        if (res.skipped) skippedCount++;
        else onWritten();
      } else {
        failCount++;
        if (res.error) lastError = res.error;
      }
    };

    // 1. トレーニング記録が存在する種目ノートのみ一括出力
    if (settings.exportExercises) {
      try {
        const activeExercises = await conn.getAllAsync<{ id: number; name: string }>(
          `SELECT DISTINCT e.id, e.name
           FROM exercises e
           JOIN workout_exercises we ON e.id = we.exercise_id
           JOIN workout_sets ws ON we.id = ws.workout_exercise_id`
        );
        for (const ex of activeExercises) {
          const res = await exportExerciseNoteToVaultResult(ex.id, ex.name, exercisesFolderUri, settings.vaultUri);
          recordResult(res, () => { exercisesCount++; });
        }
      } catch (e) {
        console.error('Failed to export all exercises:', e);
        failCount++;
        lastError = formatVaultWriteError(e);
      }
    }

    // 2. ルーティンノートを一括出力
    if (settings.exportRoutines) {
      try {
        const res = await exportAllRoutinesToVaultResult(routinesFolderUri, settings.vaultUri);
        routinesCount += res.writtenCount;
        skippedCount += res.skippedCount;
        failCount += res.failCount;
        if (res.error) lastError = res.error;
      } catch (e) {
        console.error('Failed to export all routines:', e);
        failCount++;
        lastError = formatVaultWriteError(e);
      }
    }

    // 3. 日付ごとのログを出力
    const sortedDates = Array.from(datesSet).sort();

    for (const dateStr of sortedDates) {
      try {
        const dayData = await fetchDayLifelogData(dateStr, settings);

        const useWorkoutEmbeds = settings.exportWorkouts && settings.exportMode !== 'append';

        if (useWorkoutEmbeds && dayData.workouts.length > 0) {
          const workoutsMonthUri = await getDateSubfolderUri(workoutsFolderUri, dateStr);
          for (const workoutData of dayData.workouts) {
            const workoutMd = formatWorkoutToObsidianMarkdown(workoutData, dayData);
            const fileName = buildWorkoutObsidianNoteName(workoutData, true, dateStr);
            const res = await writeOrAppendFileToVaultResult(workoutsMonthUri, fileName, workoutMd, false, settings.vaultUri);
            recordResult(res, () => { workoutsCount++; });
          }
        }

        if (settings.exportWater && dayData.waterLogs.length > 0) {
          const waterMonthUri = await getDateSubfolderUri(waterFolderUri, dateStr);
          const totalWater = dayData.waterLogs.reduce((sum, item) => sum + (item.amount || 0), 0);
          let waterMd = `# 💧 水分補給ログ (${dateStr})\n\n- **合計**: ${totalWater} ml\n\n| Time | Amount | Caffeine |\n|---|---|---|\n`;
          dayData.waterLogs.forEach((item) => {
            const time = item.timestamp ? format(new Date(item.timestamp), 'HH:mm') : '-';
            waterMd += `| ${time} | ${item.amount} ml | ${item.caffeine || 0} mg |\n`;
          });
          const res = await writeOrAppendFileToVaultResult(waterMonthUri, `${dateStr}_water.md`, waterMd, false, settings.vaultUri);
          recordResult(res, () => { waterCount++; });
        }

        if (settings.exportTime && dayData.timeLogs.length > 0) {
          const timeMonthUri = await getDateSubfolderUri(timeFolderUri, dateStr);
          const totalMins = dayData.timeLogs.reduce((sum, item) => sum + (item.duration_minutes != null ? item.duration_minutes : (item.duration_seconds ? Math.floor(item.duration_seconds / 60) : 0)), 0);
          let timeMd = `# ⏱ 時間管理ログ (${dateStr})\n\n- **総集中時間**: ${totalMins} 分\n\n| Activity | Duration | Notes |\n|---|---|---|\n`;
          dayData.timeLogs.forEach((item) => {
            const mins = item.duration_minutes != null ? item.duration_minutes : (item.duration_seconds ? Math.floor(item.duration_seconds / 60) : 0);
            const name = item.activity_name || item.category || item.name || '作業';
            timeMd += `| ${name} | ${mins} 分 | ${item.notes || '-'} |\n`;
          });
          const res = await writeOrAppendFileToVaultResult(timeMonthUri, `${dateStr}_time.md`, timeMd, false, settings.vaultUri);
          recordResult(res, () => { timeCount++; });
        }

        if (settings.exportHabits && dayData.habitLogs.length > 0) {
          const habitsMonthUri = await getDateSubfolderUri(habitsFolderUri, dateStr);
          let habitMd = `# ✅ 習慣カウンターログ (${dateStr})\n\n| Habit | Count |\n|---|---|\n`;
          dayData.habitLogs.forEach((h) => {
            habitMd += `| ${h.name} | ${h.count} 回 |\n`;
          });
          const res = await writeOrAppendFileToVaultResult(habitsMonthUri, `${dateStr}_habits.md`, habitMd, false, settings.vaultUri);
          recordResult(res, () => { habitsCount++; });
        }

        if (settings.exportNutrition && dayData.mealLogs && dayData.mealLogs.length > 0) {
          const nutritionMonthUri = await getDateSubfolderUri(nutritionFolderUri, dateStr);
          const nutritionMd = formatNutritionLogMarkdown(dateStr, dayData.mealLogs);
          const res = await writeOrAppendFileToVaultResult(nutritionMonthUri, `${dateStr}_nutrition.md`, nutritionMd, false, settings.vaultUri);
          recordResult(res, () => { nutritionCount++; });
        }

        const dailyMd = formatDailyLogToObsidianMarkdown(
          dateStr,
          dayData.workouts,
          dayData.waterLogs,
          dayData.timeLogs,
          dayData.habitLogs,
          dayData.routineLogs,
          dayData.bodyCompositionLog,
          {
            useWorkoutEmbeds,
            mealLogs: dayData.mealLogs,
            includeHealthEmbed: settings.exportHealth && existingHealthDates.has(dateStr),
          }
        );

        const dailyMonthUri = await getDateSubfolderUri(dailyFolderUri, dateStr);
        const dailyFileName = settings.exportMode === 'append' ? `${dateStr}.md` : `TreNote_${dateStr}.md`;
        const dailyRes = await writeOrAppendFileToVaultResult(
          dailyMonthUri,
          dailyFileName,
          dailyMd,
          settings.exportMode === 'append',
          settings.vaultUri
        );
        recordResult(dailyRes, () => { dailyCount++; });
      } catch (e) {
        console.error(`Failed to export data for date ${dateStr}:`, e);
        failCount++;
        lastError = formatVaultWriteError(e);
      }
    }

    // AI プロフィール・パーソナライズ記憶ノートの出力（updated行を除き同内容ならスキップ）
    const aiMemory = useSettingsStore.getState().settings.aiCompanionMemory;
    if (aiMemory && aiMemory.trim()) {
      try {
        const profileMd = `---\ntype: ai_profile\nupdated: ${format(new Date(), 'yyyy-MM-dd HH:mm:ss')}\n---\n\n# 🧠 TreNote AI Companion Profile & Memory\n\n> 音声AIアシスタントが対話を通じて学習・記憶したユーザー情報です。\n\n${aiMemory.trim()}\n`;
        const res = await writeOrAppendFileToVaultResult(
          settings.vaultUri,
          'TreNote_AI_Profile.md',
          profileMd,
          false,
          settings.vaultUri,
          {
            contentComparator: (existing, next) =>
              stripAiProfileUpdatedLine(existing) === stripAiProfileUpdatedLine(next),
          }
        );
        if (!res.ok) {
          failCount++;
          if (res.error) lastError = res.error;
        } else if (res.skipped) {
          skippedCount++;
        }
      } catch (err) {
        console.warn('Failed to export AI profile to Obsidian', err);
      }
    }

    const successCount = dailyCount + workoutsCount + exercisesCount + waterCount + timeCount + habitsCount + routinesCount + nutritionCount;

    if (failCount === 0) {
      await saveObsidianSettings({
        lastSyncTimestamp: Date.now(),
        lastSyncStatus: 'success',
        lastSyncError: '',
      });
    } else {
      await saveObsidianSettings({
        lastSyncStatus: 'error',
        lastSyncError: lastError || `${failCount}件のファイル書き込みに失敗しました。保存先フォルダや同期状態を確認してください。`,
      });
    }

    return {
      successCount,
      skippedCount,
      failCount,
      details: {
        dailyCount,
        workoutsCount,
        exercisesCount,
        waterCount,
        timeCount,
        habitsCount,
        routinesCount,
        nutritionCount,
      },
    };
  });
};

/**
 * セクションを結合・上書き更新するヘルパー関数
 */
const mergeSectionText = (existingText: string, sectionHeader: string, newSectionContent: string): string => {
  const trimHeader = sectionHeader.trim();
  if (!existingText.trim()) return newSectionContent;
  const headerIndex = existingText.indexOf(trimHeader);
  if (headerIndex === -1) return existingText.trimEnd() + '\n\n' + newSectionContent;

  const headerLevel = Math.max(1, trimHeader.match(/^#+/)?.[0].length || 1);
  const textAfterHeader = existingText.substring(headerIndex + trimHeader.length);
  const lines = textAfterHeader.split('\n');
  let nextHeaderOffset = textAfterHeader.length;
  let currentOffset = 0;
  for (const line of lines) {
    const trimmedLine = line.trimStart();
    if (trimmedLine.startsWith('#')) {
      const currentLevel = trimmedLine.match(/^#+/)?.[0].length || 0;
      if (currentLevel <= headerLevel && currentOffset > 0) {
        nextHeaderOffset = currentOffset;
        break;
      }
    }
    currentOffset += line.length + 1;
  }
  const before = existingText.substring(0, headerIndex);
  const after = textAfterHeader.substring(Math.min(nextHeaderOffset, textAfterHeader.length));
  return (before.trimEnd() + '\n\n' + newSectionContent + '\n\n' + after.trimStart()).trim();
};

/**
 * Health Connect のデータを Obsidian のデイリーノートへ保存
 */
export const exportHealthDataToObsidian = async (
  healthData: DailyHealthData,
  subFolderOverride?: string
): Promise<boolean> => {
  if (!isAndroidPlatform()) return false;
  return await runWithObsidianLock(async () => {
    const settings = await getObsidianSettings();
    if (!settings.enabled || !settings.vaultUri || !settings.exportHealth) {
      return false;
    }

    try {
      const baseUri = await getBaseFolderUri(settings);
      const targetFolder = subFolderOverride || settings.folderHealth;
      const healthFolderUri = await getOrCreateSubfolderUri(baseUri, targetFolder);
      const dateStr = healthData.date;
      const healthMonthUri = await getDateSubfolderUri(healthFolderUri, dateStr);
      const fileName = `${dateStr}_health.md`;

      const sectionHeader = '## 📊 ヘルスデータレポート';
      const newContent = formatHealthDataToMarkdown(healthData);
      const res = await writeOrMergeSectionFileResult(healthMonthUri, fileName, sectionHeader, newContent);
      if (!res.ok) {
        await recordObsidianSyncError(res.error);
        return false;
      }
      return true;
    } catch (e) {
      console.error('Failed to export health data to Obsidian:', e);
      await recordObsidianSyncError(e);
      return false;
    }
  });
};

/**
 * 体組成ログ（体重・体脂肪率・骨格測定値など）を Obsidian のデイリーノートへエクスポート
 */
export const exportBodyCompositionToObsidian = async (
  log: import('../types/bodyComposition').BodyCompositionLog,
  subFolderOverride?: string
): Promise<boolean> => {
  if (!isAndroidPlatform()) return false;
  return await runWithObsidianLock(async () => {
    const settings = await getObsidianSettings();
    if (!settings.enabled || !settings.vaultUri || !settings.exportBodyComposition) {
      return false;
    }

    try {
      const baseUri = await getBaseFolderUri(settings);
      const targetFolder = subFolderOverride || settings.folderDaily;
      const dailyFolderUri = await getOrCreateSubfolderUri(baseUri, targetFolder);
      const dateStr = log.date;
      const dailyMonthUri = await getDateSubfolderUri(dailyFolderUri, dateStr);
      const fileName = settings.exportMode === 'append' ? `${dateStr}.md` : `TreNote_${dateStr}.md`;

      const sectionHeader = '## ⚖️ 体組成＆筋肥大限界';
      const lines = [
        `## ⚖️ 体組成＆筋肥大限界 (${log.date})`,
        `- ⚖️ **体重**: ${log.weight !== null ? `${log.weight.toFixed(1)} kg` : '--'}`,
        `- 📉 **体脂肪率**: ${log.body_fat_rate !== null ? `${log.body_fat_rate.toFixed(1)} %` : '--'}`,
        `- 💪 **除脂肪体重 (LBM)**: ${log.lbm !== null ? `${log.lbm.toFixed(1)} kg` : '--'}`,
        `- 🧬 **骨格筋量**: ${log.muscle_mass !== null ? `${log.muscle_mass.toFixed(1)} kg` : '--'}`,
        ...formatBodyCompositionMeasurementLines(log),
      ];

      if (log.memo) lines.push(`- 📝 **メモ**: ${log.memo}`);

      const newContent = lines.join('\n');
      const res = await writeOrMergeSectionFileResult(dailyMonthUri, fileName, sectionHeader, newContent);
      if (!res.ok) {
        await recordObsidianSyncError(res.error);
        return false;
      }
      return true;
    } catch (e) {
      console.error('Failed to export body composition to Obsidian:', e);
      await recordObsidianSyncError(e);
      return false;
    }
  });
};




