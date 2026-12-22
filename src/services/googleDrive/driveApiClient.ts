import { Platform } from 'react-native';
import {
  configureGoogleSignIn,
  getGoogleSigninModule,
  runGoogleSigninExclusive,
} from '../accountSyncService';

export const GOOGLE_DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const FULL_GOOGLE_DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive';
const DRIVE_AUTH_SCOPES = ['email', 'profile', GOOGLE_DRIVE_SCOPE];
const DRIVE_FILES_API = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files';

export interface DriveFileMetadata {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  size?: string;
}

function escapeDriveQueryValue(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function hasDriveScope(scopes?: string[] | null): boolean {
  if (!Array.isArray(scopes)) return false;
  return scopes.some(
    (s) =>
      s === GOOGLE_DRIVE_SCOPE ||
      s === FULL_GOOGLE_DRIVE_SCOPE ||
      s.endsWith('/auth/drive.file') ||
      s.endsWith('/auth/drive')
  );
}

function isMissingAccountEmailError(err: any): boolean {
  const msg = String(err?.message || err || '').toLowerCase();
  return msg.includes('name must not be empty');
}

function isGoogleSigninCancelled(err: any, pkg?: any): boolean {
  const code = String(err?.code ?? '');
  const cancelledCode = String(pkg?.statusCodes?.SIGN_IN_CANCELLED ?? 'SIGN_IN_CANCELLED');
  if (code === cancelledCode || code === 'SIGN_IN_CANCELLED' || code === '12501') {
    return true;
  }
  const msg = String(err?.message || err || '').toLowerCase();
  return msg.includes('cancel');
}

export function formatGoogleDriveAuthError(err: any, pkg?: any): string {
  const rawCode = String(err?.code ?? '').toUpperCase();
  const rawMsg = String(err?.message || err || '');
  const lower = rawMsg.toLowerCase();

  if (
    rawCode === '10' ||
    rawCode === 'DEVELOPER_ERROR' ||
    lower.includes('developer_error')
  ) {
    return 'Google認証の設定エラー（アプリ署名またはクライアント設定の不一致）が発生しました。最新ビルドへの更新をご確認ください。';
  }

  if (
    rawCode === '7' ||
    rawCode === 'NETWORK_ERROR' ||
    lower.includes('network') ||
    lower.includes('timed out') ||
    lower.includes('failed to fetch')
  ) {
    return 'ネットワークに接続できません。通信環境を確認して再試行してください。';
  }

  if (
    rawCode === String(pkg?.statusCodes?.PLAY_SERVICES_NOT_AVAILABLE ?? 'PLAY_SERVICES_NOT_AVAILABLE').toUpperCase() ||
    lower.includes('play services')
  ) {
    return 'Google Play 開発者サービスが利用できないか更新が必要です。';
  }

  if (
    lower.includes('access_denied') ||
    lower.includes('permission') ||
    lower.includes('unverified') ||
    lower.includes('insufficient')
  ) {
    return 'Googleドライブへのアクセス権限が確認できません。設定画面から再連携をお試しください。';
  }

  const codePrefix = err?.code ? `[${err.code}] ` : '';
  return `${codePrefix}${rawMsg || 'Googleドライブ連携に失敗しました'}`;
}

const IOS_UNSUPPORTED_DRIVE_MSG =
  '現在 iOS 版 Google ドライブ連携は準備中です（Android 版で先行対応しています）。';

async function authorizeGoogleDriveUnlocked(): Promise<{
  success: boolean;
  email?: string;
  error?: string;
  cancelled?: boolean;
}> {
  if (Platform.OS === 'ios') {
    return {
      success: false,
      error: IOS_UNSUPPORTED_DRIVE_MSG,
    };
  }

  const pkg = getGoogleSigninModule();
  if (!pkg) {
    return {
      success: false,
      error: 'ネイティブモジュール (@react-native-google-signin) が利用できません',
    };
  }

  try {
    configureGoogleSignIn(DRIVE_AUTH_SCOPES);
    await pkg.GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });

    let currentUser = pkg.GoogleSignin.getCurrentUser();

    // メールアドレス欠損キャッシュがある場合はサインアウトして再サインインで全項目・全スコープを取り直す
    if (!currentUser || !currentUser.user?.email) {
      if (currentUser && typeof pkg.GoogleSignin.signOut === 'function') {
        await pkg.GoogleSignin.signOut().catch(() => {});
      }
      const res = await pkg.GoogleSignin.signIn();
      if (res?.type === 'cancelled') {
        return { success: false, cancelled: true };
      }
      currentUser = res?.data ?? pkg.GoogleSignin.getCurrentUser();
    }

    if (!currentUser) {
      return { success: false, error: 'Googleアカウントを取得できませんでした' };
    }

    if (!hasDriveScope(currentUser.scopes)) {
      const scopeRes = await pkg.GoogleSignin.addScopes({
        scopes: [GOOGLE_DRIVE_SCOPE],
      });
      if (scopeRes?.type === 'cancelled') {
        return {
          success: false,
          cancelled: true,
        };
      }
      currentUser = pkg.GoogleSignin.getCurrentUser() ?? scopeRes?.data ?? currentUser;

      // Android で addScopes 後に getLastSignedInAccount から email やスコープが抜けるケースへのフォールバック
      if (!currentUser?.user?.email || !hasDriveScope(currentUser.scopes)) {
        if (typeof pkg.GoogleSignin.signOut === 'function') {
          await pkg.GoogleSignin.signOut().catch(() => {});
        }
        const reRes = await pkg.GoogleSignin.signIn();
        if (reRes?.type === 'cancelled') {
          return {
            success: false,
            cancelled: true,
          };
        }
        currentUser = reRes?.data ?? pkg.GoogleSignin.getCurrentUser();
      }
    }

    // トークンが取得できることまで検証する（キャッシュ欠損時は再ログインして1回リカバリ）
    let tokens: { idToken?: string; accessToken?: string } | null = null;
    try {
      tokens = await pkg.GoogleSignin.getTokens();
    } catch (tokenErr: any) {
      if (isMissingAccountEmailError(tokenErr)) {
        if (typeof pkg.GoogleSignin.signOut === 'function') {
          await pkg.GoogleSignin.signOut().catch(() => {});
        }
        const reRes = await pkg.GoogleSignin.signIn();
        if (reRes?.type === 'cancelled') {
          return { success: false, cancelled: true };
        }
        currentUser = reRes?.data ?? pkg.GoogleSignin.getCurrentUser();
        tokens = await pkg.GoogleSignin.getTokens();
      } else {
        throw tokenErr;
      }
    }

    if (!tokens?.accessToken) {
      return {
        success: false,
        error: 'Googleドライブ用アクセストークンの取得に失敗しました',
      };
    }

    return {
      success: true,
      email: currentUser?.user?.email,
    };
  } catch (error: any) {
    if (isGoogleSigninCancelled(error, pkg)) {
      return {
        success: false,
        cancelled: true,
      };
    }
    return {
      success: false,
      error: formatGoogleDriveAuthError(error, pkg),
    };
  }
}

/**
 * Google Sign-In 経由で Drive 権限を付与する（インタラクティブ）
 */
export function authorizeGoogleDrive(): Promise<{
  success: boolean;
  email?: string;
  error?: string;
  cancelled?: boolean;
}> {
  return runGoogleSigninExclusive(() => authorizeGoogleDriveUnlocked());
}

async function getDriveAccessTokenUnlocked(options?: {
  interactive?: boolean;
  forceRefresh?: boolean;
}): Promise<{ accessToken: string | null; email?: string; error?: string; cancelled?: boolean }> {
  if (Platform.OS === 'ios') {
    return {
      accessToken: null,
      error: IOS_UNSUPPORTED_DRIVE_MSG,
    };
  }

  const pkg = getGoogleSigninModule();
  if (!pkg) {
    return { accessToken: null, error: 'Google Sign-Inモジュールが未対応です' };
  }

  try {
    configureGoogleSignIn(DRIVE_AUTH_SCOPES);

    let currentUser = pkg.GoogleSignin.getCurrentUser();
    if (!currentUser || !currentUser.user?.email) {
      try {
        const silent = await pkg.GoogleSignin.signInSilently();
        if (silent?.type === 'success') {
          currentUser = silent.data;
        }
      } catch {
        // silent sign-in failure is handled below
      }
    }

    if (
      (!currentUser || !currentUser.user?.email || !hasDriveScope(currentUser.scopes)) &&
      options?.interactive
    ) {
      const auth = await authorizeGoogleDriveUnlocked();
      if (!auth.success) {
        return { accessToken: null, error: auth.error, cancelled: auth.cancelled };
      }
      currentUser = pkg.GoogleSignin.getCurrentUser();
    }

    if (!currentUser) {
      return {
        accessToken: null,
        error: 'Googleアカウントにサインインしていません',
      };
    }

    if (!currentUser.user?.email) {
      return {
        accessToken: null,
        error: 'Googleアカウント情報の再同期が必要です（設定画面から再連携してください）',
      };
    }

    if (!hasDriveScope(currentUser.scopes)) {
      return {
        accessToken: null,
        email: currentUser.user?.email,
        error: 'Googleドライブの権限が未付与です（設定画面から連携してください）',
      };
    }

    let tokens = await pkg.GoogleSignin.getTokens();
    if (options?.forceRefresh && tokens?.accessToken) {
      await pkg.GoogleSignin.clearCachedAccessToken(tokens.accessToken);
      tokens = await pkg.GoogleSignin.getTokens();
    }

    if (!tokens?.accessToken) {
      return {
        accessToken: null,
        email: currentUser.user?.email,
        error: 'アクセストークンを取得できませんでした',
      };
    }

    return {
      accessToken: tokens.accessToken,
      email: currentUser.user?.email,
    };
  } catch (error: any) {
    if (isGoogleSigninCancelled(error, pkg)) {
      return {
        accessToken: null,
        cancelled: true,
      };
    }
    return {
      accessToken: null,
      error: formatGoogleDriveAuthError(error, pkg),
    };
  }
}

/**
 * 有効な Google OAuth アクセストークンを取得する
 */
export function getDriveAccessToken(options?: {
  interactive?: boolean;
  forceRefresh?: boolean;
}): Promise<{ accessToken: string | null; email?: string; error?: string; cancelled?: boolean }> {
  return runGoogleSigninExclusive(() => getDriveAccessTokenUnlocked(options));
}

export class DriveAuthCancelledError extends Error {
  constructor() {
    super('Googleログインがキャンセルされました');
    this.name = 'DriveAuthCancelledError';
  }
}

async function fetchDriveWithRetry(
  url: string,
  init: RequestInit,
  interactive = false
): Promise<Response> {
  const tokenRes = await getDriveAccessToken({ interactive });
  if (tokenRes.cancelled) {
    throw new DriveAuthCancelledError();
  }
  if (!tokenRes.accessToken) {
    throw new Error(tokenRes.error || 'Google Drive未認証です');
  }

  const doFetch = (token: string) => {
    const headers = new Headers(init.headers || {});
    headers.set('Authorization', `Bearer ${token}`);
    return fetch(url, { ...init, headers });
  };

  let res = await doFetch(tokenRes.accessToken);
  if (res.status === 401) {
    const refreshed = await getDriveAccessToken({
      interactive,
      forceRefresh: true,
    });
    if (refreshed.cancelled) {
      throw new DriveAuthCancelledError();
    }
    if (refreshed.accessToken) {
      res = await doFetch(refreshed.accessToken);
    }
  }
  return res;
}

async function parseDriveError(res: Response, fallback: string): Promise<string> {
  let msg = fallback;
  try {
    const text = await res.text();
    if (text) {
      try {
        const json = JSON.parse(text);
        msg = json?.error?.message || text;
      } catch {
        msg = text;
      }
    }
  } catch {
    // ignore body read error
  }

  if (res.status === 401 || res.status === 403) {
    return `Googleドライブのアクセス権限が確認できません。設定画面から再連携をお試しください (HTTP ${res.status}: ${msg})`;
  }
  if (res.status === 404) {
    return `同期先のフォルダまたはファイルが見つかりません。フォルダ設定をご確認ください (HTTP 404: ${msg})`;
  }
  return `HTTP ${res.status}: ${msg}`;
}

/**
 * 指定親フォルダ直下の Google Drive フォルダ一覧を取得する
 */
export async function listDriveFolders(
  parentId: string = 'root',
  interactive = true
): Promise<DriveFileMetadata[]> {
  const safeParentId = escapeDriveQueryValue((parentId || 'root').trim() || 'root');
  const q = `'${safeParentId}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;

  const folders: DriveFileMetadata[] = [];
  let pageToken: string | undefined;

  for (let page = 0; page < 3; page += 1) {
    const tokenParam = pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : '';
    const url = `${DRIVE_FILES_API}?q=${encodeURIComponent(
      q
    )}&fields=nextPageToken,files(id,name,mimeType,modifiedTime)&orderBy=name&pageSize=100&includeItemsFromAllDrives=false&supportsAllDrives=false${tokenParam}`;

    const res = await fetchDriveWithRetry(url, { method: 'GET' }, interactive);
    if (!res.ok) {
      throw new Error(await parseDriveError(res, 'フォルダ一覧の取得に失敗しました'));
    }

    const data = await res.json();
    if (Array.isArray(data?.files)) {
      folders.push(...data.files);
    }
    pageToken = data?.nextPageToken;
    if (!pageToken) break;
  }

  return folders;
}

/**
 * Google Drive 上に新規フォルダを作成する
 */
export async function createDriveFolder(
  folderName: string,
  parentId: string = 'root',
  interactive = true
): Promise<DriveFileMetadata> {
  const cleanName = folderName.trim();
  if (!cleanName) {
    throw new Error('フォルダ名を入力してください');
  }

  const body: Record<string, any> = {
    name: cleanName,
    mimeType: 'application/vnd.google-apps.folder',
  };
  if (parentId && parentId !== 'root') {
    body.parents = [parentId];
  }

  const createRes = await fetchDriveWithRetry(
    `${DRIVE_FILES_API}?fields=id,name,mimeType,modifiedTime`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    },
    interactive
  );
  if (!createRes.ok) {
    throw new Error(await parseDriveError(createRes, 'フォルダ作成に失敗しました'));
  }
  const created = (await createRes.json()) as DriveFileMetadata;
  if (!created?.id) {
    throw new Error('作成したフォルダのIDを取得できませんでした');
  }
  return created;
}

/**
 * 同期用フォルダを検索し、無ければ作成して ID を返す
 */
export async function ensureDriveFolder(
  folderName: string,
  knownFolderId?: string,
  interactive = false
): Promise<string> {
  const safeName = (folderName || 'TreNote_AI_Sync').trim();

  if (knownFolderId) {
    const checkUrl = `${DRIVE_FILES_API}/${encodeURIComponent(
      knownFolderId
    )}?fields=id,name,trashed,mimeType`;
    const checkRes = await fetchDriveWithRetry(checkUrl, { method: 'GET' }, interactive);
    if (checkRes.ok) {
      const meta = await checkRes.json();
      if (
        meta?.id &&
        !meta.trashed &&
        meta.mimeType === 'application/vnd.google-apps.folder'
      ) {
        return meta.id;
      }
    } else if (checkRes.status !== 403 && checkRes.status !== 404) {
      throw new Error(await parseDriveError(checkRes, 'フォルダ確認に失敗しました'));
    }
  }

  const q = `name = '${escapeDriveQueryValue(
    safeName
  )}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  const searchUrl = `${DRIVE_FILES_API}?q=${encodeURIComponent(
    q
  )}&fields=files(id,name,modifiedTime)&orderBy=modifiedTime desc&pageSize=5`;

  const searchRes = await fetchDriveWithRetry(searchUrl, { method: 'GET' }, interactive);
  if (!searchRes.ok) {
    throw new Error(await parseDriveError(searchRes, 'フォルダ検索に失敗しました'));
  }
  const searchJson = await searchRes.json();
  if (Array.isArray(searchJson?.files) && searchJson.files.length > 0) {
    return searchJson.files[0].id;
  }

  const createRes = await fetchDriveWithRetry(
    `${DRIVE_FILES_API}?fields=id,name`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: safeName,
        mimeType: 'application/vnd.google-apps.folder',
      }),
    },
    interactive
  );
  if (!createRes.ok) {
    throw new Error(await parseDriveError(createRes, 'フォルダ作成に失敗しました'));
  }
  const created = await createRes.json();
  if (!created?.id) {
    throw new Error('フォルダIDを取得できませんでした');
  }
  return created.id;
}

/**
 * フォルダ内の特定ファイル（最新1件）を検索する
 */
export async function findFileInFolder(
  folderId: string,
  fileName: string,
  interactive = false
): Promise<DriveFileMetadata | null> {
  const q = `'${escapeDriveQueryValue(folderId)}' in parents and name = '${escapeDriveQueryValue(
    fileName
  )}' and trashed = false`;
  const url = `${DRIVE_FILES_API}?q=${encodeURIComponent(
    q
  )}&fields=files(id,name,mimeType,modifiedTime,size)&orderBy=modifiedTime desc&pageSize=5`;

  const res = await fetchDriveWithRetry(url, { method: 'GET' }, interactive);
  if (!res.ok) {
    throw new Error(await parseDriveError(res, `ファイル検索に失敗しました (${fileName})`));
  }
  const data = await res.json();
  if (Array.isArray(data?.files) && data.files.length > 0) {
    return data.files[0];
  }
  return null;
}

/**
 * Google Drive 上の UTF-8 テキストファイルを作成または上書き更新する
 */
export async function upsertTextFileInFolder(params: {
  folderId: string;
  fileName: string;
  content: string;
  mimeType: string;
  existingFileId?: string;
  interactive?: boolean;
}): Promise<DriveFileMetadata> {
  const { folderId, fileName, content, mimeType, existingFileId, interactive = false } = params;

  let targetFileId = existingFileId;
  if (!targetFileId) {
    const existing = await findFileInFolder(folderId, fileName, interactive);
    targetFileId = existing?.id;
  }

  const performUpsert = async (fileId?: string): Promise<Response> => {
    const boundary = `treno_drive_boundary_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const metadata = fileId
      ? { name: fileName, mimeType }
      : { name: fileName, mimeType, parents: [folderId] };

    const multipartBody =
      `--${boundary}\r\n` +
      `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
      `${JSON.stringify(metadata)}\r\n` +
      `--${boundary}\r\n` +
      `Content-Type: ${mimeType}; charset=UTF-8\r\n\r\n` +
      `${content}\r\n` +
      `--${boundary}--`;

    const url = fileId
      ? `${DRIVE_UPLOAD_API}/${encodeURIComponent(
          fileId
        )}?uploadType=multipart&fields=id,name,mimeType,modifiedTime`
      : `${DRIVE_UPLOAD_API}?uploadType=multipart&fields=id,name,mimeType,modifiedTime`;

    return await fetchDriveWithRetry(
      url,
      {
        method: fileId ? 'PATCH' : 'POST',
        headers: {
          'Content-Type': `multipart/related; boundary=${boundary}`,
        },
        body: multipartBody,
      },
      interactive
    );
  };

  let res = await performUpsert(targetFileId);

  // キャッシュ済みファイルIDが外部で削除されていた場合（404）のみ再検索・再作成する
  if (res.status === 404 && existingFileId && targetFileId === existingFileId) {
    const refound = await findFileInFolder(folderId, fileName, interactive);
    res = await performUpsert(refound?.id);
  }

  if (!res.ok) {
    throw new Error(await parseDriveError(res, `アップロード失敗 (${fileName})`));
  }

  return (await res.json()) as DriveFileMetadata;
}

/**
 * Google Drive ファイルの中身をテキストとして読み取る
 */
export async function downloadTextFileById(
  fileId: string,
  interactive = false
): Promise<string> {
  const url = `${DRIVE_FILES_API}/${encodeURIComponent(fileId)}?alt=media`;
  const res = await fetchDriveWithRetry(url, { method: 'GET' }, interactive);
  if (!res.ok) {
    throw new Error(await parseDriveError(res, 'ファイルダウンロードに失敗しました'));
  }
  return await res.text();
}
