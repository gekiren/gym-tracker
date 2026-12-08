import { create } from 'zustand';
import {
  MusicRemoteCommand,
  MusicRemoteCommandResult,
  sendMusicRemoteCommand,
} from '../../modules/music-player-bridge';
import {
  DEFAULT_BUILTIN_PLAYLISTS,
  MusicSyncFailureReason,
  SyncedPlaylistItem,
  fetchMusicPlaylistsFromCloud,
  loadCachedMusicSyncState,
  saveMusicSelection,
  saveMusicShuffle,
} from '../services/musicSyncService';

const SYNC_THROTTLE_MS = 60_000;

export interface MusicSyncState {
  playlists: SyncedPlaylistItem[];
  selectedPlaylistId: string;
  selectedPlaylistName: string;
  shuffle: boolean;
  lastSyncedAt: string | null;
  isSyncing: boolean;
  isSendingCommand: boolean;
  lastError: string | null;
  lastSyncReason: MusicSyncFailureReason | null;
  isHydrated: boolean;
  lastSyncedEpochMs: number;

  loadCachedState: () => Promise<void>;
  syncPlaylists: (force?: boolean) => Promise<void>;
  selectPlaylist: (item: SyncedPlaylistItem) => Promise<void>;
  toggleShuffle: () => Promise<void>;
  playSelectedPlaylist: () => Promise<MusicRemoteCommandResult>;
  playPlaylist: (item: SyncedPlaylistItem) => Promise<MusicRemoteCommandResult>;
  sendControlCommand: (
    command: Exclude<MusicRemoteCommand, 'play_playlist'>
  ) => Promise<MusicRemoteCommandResult>;
}

export const useMusicSyncStore = create<MusicSyncState>((set, get) => ({
  playlists: DEFAULT_BUILTIN_PLAYLISTS,
  selectedPlaylistId: 'favorites',
  selectedPlaylistName: DEFAULT_BUILTIN_PLAYLISTS[0].name,
  shuffle: false,
  lastSyncedAt: null,
  isSyncing: false,
  isSendingCommand: false,
  lastError: null,
  lastSyncReason: null,
  isHydrated: false,
  lastSyncedEpochMs: 0,

  loadCachedState: async () => {
    try {
      const cached = await loadCachedMusicSyncState();
      set({
        playlists: cached.playlists,
        selectedPlaylistId: cached.selectedPlaylistId,
        selectedPlaylistName: cached.selectedPlaylistName,
        shuffle: cached.shuffle,
        lastSyncedAt: cached.lastSyncedAt,
        isHydrated: true,
      });
    } catch (err) {
      console.warn('Failed to load cached music sync state:', err);
      set({ isHydrated: true });
    }
  },

  syncPlaylists: async (force = false) => {
    const state = get();
    if (state.isSyncing) return;

    const now = Date.now();
    if (!force && state.lastSyncedEpochMs > 0 && now - state.lastSyncedEpochMs < SYNC_THROTTLE_MS) {
      return;
    }

    set({ isSyncing: true, lastError: null, lastSyncReason: null });

    const res = await fetchMusicPlaylistsFromCloud();
    const currentSelectedId = get().selectedPlaylistId;
    const matched = res.playlists.find((p) => p.id === currentSelectedId);

    if (res.success) {
      if (matched && matched.name !== get().selectedPlaylistName) {
        await saveMusicSelection(matched.id, matched.name).catch(() => {});
      } else if (!matched) {
        await saveMusicSelection('favorites', DEFAULT_BUILTIN_PLAYLISTS[0].name).catch(() => {});
      }

      set({
        playlists: res.playlists,
        lastSyncedAt: res.updatedAt,
        selectedPlaylistId: matched ? matched.id : 'favorites',
        selectedPlaylistName: matched ? matched.name : DEFAULT_BUILTIN_PLAYLISTS[0].name,
        isSyncing: false,
        lastError: null,
        lastSyncReason: null,
        lastSyncedEpochMs: Date.now(),
      });
    } else {
      set({
        playlists: res.playlists,
        lastSyncedAt: res.updatedAt,
        isSyncing: false,
        lastError: res.error || null,
        lastSyncReason: res.reason || null,
      });
    }
  },

  selectPlaylist: async (item) => {
    set({
      selectedPlaylistId: item.id,
      selectedPlaylistName: item.name,
    });
    await saveMusicSelection(item.id, item.name).catch((err) =>
      console.warn('Failed to persist music selection:', err)
    );
  },

  toggleShuffle: async () => {
    const next = !get().shuffle;
    set({ shuffle: next });
    await saveMusicShuffle(next).catch((err) =>
      console.warn('Failed to persist music shuffle:', err)
    );
  },

  playSelectedPlaylist: async () => {
    const { selectedPlaylistId, shuffle } = get();
    set({ isSendingCommand: true });
    try {
      return await sendMusicRemoteCommand({
        command: 'play_playlist',
        playlistId: selectedPlaylistId,
        shuffle,
      });
    } finally {
      set({ isSendingCommand: false });
    }
  },

  playPlaylist: async (item) => {
    await get().selectPlaylist(item);
    return get().playSelectedPlaylist();
  },

  sendControlCommand: async (command) => {
    set({ isSendingCommand: true });
    try {
      return await sendMusicRemoteCommand({ command });
    } finally {
      set({ isSendingCommand: false });
    }
  },
}));
