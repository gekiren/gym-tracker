import { getSettings, saveSetting } from '../db/database';
import { getValidGoogleIdTokenSilently } from './accountSyncService';

export const MUSIC_PLAYLISTS_API_URL =
  'https://gym-tracker-ai-proxy.toshi-diyil.workers.dev/api/music/playlists';

export const SETTING_MUSIC_CACHED_PLAYLISTS = 'music_cached_playlists';
export const SETTING_MUSIC_PLAYLISTS_UPDATED_AT = 'music_playlists_updated_at';
export const SETTING_MUSIC_SELECTED_PLAYLIST_ID = 'music_selected_playlist_id';
export const SETTING_MUSIC_SELECTED_PLAYLIST_NAME = 'music_selected_playlist_name';
export const SETTING_MUSIC_SHUFFLE_ENABLED = 'music_shuffle_enabled';

export interface SyncedPlaylistItem {
  id: string;
  name: string;
  type: 'builtin' | 'custom' | 'folder';
  trackCount: number;
  updatedAt: number;
}

export interface CachedMusicSyncState {
  playlists: SyncedPlaylistItem[];
  selectedPlaylistId: string;
  selectedPlaylistName: string;
  shuffle: boolean;
  lastSyncedAt: string | null;
}

export type MusicSyncFailureReason = 'not_signed_in' | 'auth' | 'network' | 'server';

export interface FetchMusicPlaylistsResult {
  success: boolean;
  playlists: SyncedPlaylistItem[];
  updatedAt: string | null;
  reason?: MusicSyncFailureReason;
  error?: string;
}

export const DEFAULT_BUILTIN_PLAYLISTS: SyncedPlaylistItem[] = [
  {
    id: 'favorites',
    name: 'お気に入り',
    type: 'builtin',
    trackCount: 0,
    updatedAt: 0,
  },
  {
    id: 'all',
    name: '全曲',
    type: 'builtin',
    trackCount: 0,
    updatedAt: 0,
  },
  {
    id: 'recents',
    name: '最近再生した曲',
    type: 'builtin',
    trackCount: 0,
    updatedAt: 0,
  },
  {
    id: 'top_tracks',
    name: 'よく聴く曲',
    type: 'builtin',
    trackCount: 0,
    updatedAt: 0,
  },
];

const BUILTIN_ORDER = DEFAULT_BUILTIN_PLAYLISTS.map((p) => p.id);

const BUILTIN_I18N_KEYS: Record<string, string> = {
  all: 'ui.music_sync.builtin_all',
  favorites: 'ui.music_sync.builtin_favorites',
  recents: 'ui.music_sync.builtin_recents',
  top_tracks: 'ui.music_sync.builtin_top_tracks',
};

/**
 * 組み込みプレイリストIDを現在言語の翻訳キーで表示名に変換する
 */
export function resolvePlaylistDisplayName(
  playlistId: string,
  fallbackName: string,
  t: (key: string) => string
): string {
  const key = BUILTIN_I18N_KEYS[playlistId];
  if (key) {
    return t(key);
  }
  return fallbackName;
}

/**
 * クラウドから取得したプレイリスト配列とデフォルト組み込みプレイリストをマージする。
 * - 重複IDを排除し、クラウド側の最新メタデータ（曲数・更新日時）を優先する
 * - 組み込み4種を先頭に、続いてカスタム/フォルダプレイリストを並べる
 * - クラウドが空配列でも組み込み4種は必ず残す
 */
export function mergeWithBuiltinPlaylists(
  cloudPlaylists: SyncedPlaylistItem[]
): SyncedPlaylistItem[] {
  const byId = new Map<string, SyncedPlaylistItem>();

  for (const builtin of DEFAULT_BUILTIN_PLAYLISTS) {
    byId.set(builtin.id, { ...builtin });
  }

  for (const item of cloudPlaylists) {
    if (!item || typeof item.id !== 'string' || typeof item.name !== 'string') {
      continue;
    }
    const existing = byId.get(item.id);
    const normalizedType: SyncedPlaylistItem['type'] =
      existing?.type === 'builtin'
        ? 'builtin'
        : item.type === 'builtin' || item.type === 'folder'
          ? item.type
          : 'custom';

    byId.set(item.id, {
      id: item.id,
      name: item.name,
      type: normalizedType,
      trackCount: Math.max(0, Number(item.trackCount) || 0),
      updatedAt: Number(item.updatedAt) || 0,
    });
  }

  const builtins: SyncedPlaylistItem[] = [];
  for (const id of BUILTIN_ORDER) {
    const item = byId.get(id);
    if (item) {
      builtins.push(item);
      byId.delete(id);
    }
  }

  const others = Array.from(byId.values());
  return [...builtins, ...others];
}

function parseCachedPlaylists(raw: string | undefined): SyncedPlaylistItem[] {
  if (!raw) {
    return mergeWithBuiltinPlaylists([]);
  }
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return mergeWithBuiltinPlaylists(parsed);
    }
  } catch (err) {
    console.warn('Failed to parse cached music playlists:', err);
  }
  return mergeWithBuiltinPlaylists([]);
}

/**
 * SQLite settings テーブルからオフラインキャッシュと選択状態を復元する
 */
export async function loadCachedMusicSyncState(): Promise<CachedMusicSyncState> {
  const settings = await getSettings();
  const playlists = parseCachedPlaylists(settings[SETTING_MUSIC_CACHED_PLAYLISTS]);
  const storedId = settings[SETTING_MUSIC_SELECTED_PLAYLIST_ID] || 'favorites';
  const matched = playlists.find((p) => p.id === storedId);
  const selectedPlaylistId = matched ? matched.id : 'favorites';
  const selectedPlaylistName =
    matched?.name ||
    settings[SETTING_MUSIC_SELECTED_PLAYLIST_NAME] ||
    DEFAULT_BUILTIN_PLAYLISTS[0].name;
  const shuffle = settings[SETTING_MUSIC_SHUFFLE_ENABLED] === 'true';
  const lastSyncedAt = settings[SETTING_MUSIC_PLAYLISTS_UPDATED_AT] || null;

  return {
    playlists,
    selectedPlaylistId,
    selectedPlaylistName,
    shuffle,
    lastSyncedAt,
  };
}

export async function saveMusicSelection(playlistId: string, playlistName: string): Promise<void> {
  await saveSetting(SETTING_MUSIC_SELECTED_PLAYLIST_ID, playlistId);
  await saveSetting(SETTING_MUSIC_SELECTED_PLAYLIST_NAME, playlistName);
}

export async function saveMusicShuffle(enabled: boolean): Promise<void> {
  await saveSetting(SETTING_MUSIC_SHUFFLE_ENABLED, enabled ? 'true' : 'false');
}

export async function saveCachedMusicPlaylists(
  playlists: SyncedPlaylistItem[],
  updatedAt: string | null
): Promise<void> {
  await saveSetting(SETTING_MUSIC_CACHED_PLAYLISTS, JSON.stringify(playlists));
  if (updatedAt) {
    await saveSetting(SETTING_MUSIC_PLAYLISTS_UPDATED_AT, updatedAt);
  }
}

/**
 * Cloudflare Worker (/api/music/playlists) から最新のプレイリスト一覧を取得しキャッシュへ保存する
 */
export async function fetchMusicPlaylistsFromCloud(): Promise<FetchMusicPlaylistsResult> {
  const idToken = await getValidGoogleIdTokenSilently();
  if (!idToken) {
    const cached = await loadCachedMusicSyncState();
    return {
      success: false,
      playlists: cached.playlists,
      updatedAt: cached.lastSyncedAt,
      reason: 'not_signed_in',
      error: 'Not signed in',
    };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);

  try {
    const response = await fetch(MUSIC_PLAYLISTS_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        idToken,
        action: 'list',
      }),
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (response.status === 401 || response.status === 403) {
      const errJson = await response.json().catch(() => null);
      const cached = await loadCachedMusicSyncState();
      return {
        success: false,
        playlists: cached.playlists,
        updatedAt: cached.lastSyncedAt,
        reason: 'auth',
        error: errJson?.error || `Auth error (HTTP ${response.status})`,
      };
    }

    if (!response.ok) {
      const errJson = await response.json().catch(() => null);
      const cached = await loadCachedMusicSyncState();
      return {
        success: false,
        playlists: cached.playlists,
        updatedAt: cached.lastSyncedAt,
        reason: 'server',
        error: errJson?.error || `Server error (HTTP ${response.status})`,
      };
    }

    const data = await response.json();
    const rawList: SyncedPlaylistItem[] = Array.isArray(data?.playlists) ? data.playlists : [];
    const merged = mergeWithBuiltinPlaylists(rawList);
    const updatedAt: string | null =
      typeof data?.updatedAt === 'string' && data.updatedAt ? data.updatedAt : null;

    await saveCachedMusicPlaylists(merged, updatedAt);

    return {
      success: true,
      playlists: merged,
      updatedAt,
    };
  } catch (err: any) {
    clearTimeout(timeoutId);
    const cached = await loadCachedMusicSyncState();
    return {
      success: false,
      playlists: cached.playlists,
      updatedAt: cached.lastSyncedAt,
      reason: 'network',
      error:
        err?.name === 'AbortError'
          ? 'Request timed out'
          : err?.message || 'Network error',
    };
  }
}
