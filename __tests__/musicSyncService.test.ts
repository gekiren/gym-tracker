import {
  DEFAULT_BUILTIN_PLAYLISTS,
  SETTING_MUSIC_CACHED_PLAYLISTS,
  SETTING_MUSIC_PLAYLISTS_UPDATED_AT,
  SETTING_MUSIC_SELECTED_PLAYLIST_ID,
  SETTING_MUSIC_SELECTED_PLAYLIST_NAME,
  SETTING_MUSIC_SHUFFLE_ENABLED,
  SyncedPlaylistItem,
  fetchMusicPlaylistsFromCloud,
  loadCachedMusicSyncState,
  mergeWithBuiltinPlaylists,
} from '../src/services/musicSyncService';
import { getSettings, saveSetting } from '../src/db/database';
import { getValidGoogleIdTokenSilently } from '../src/services/accountSyncService';
import {
  getMusicPlaybackState,
  sendMusicRemoteCommand,
} from '../modules/music-player-bridge';
import { useMusicSyncStore } from '../src/store/musicSyncStore';

jest.mock('../src/db/database', () => ({
  getSettings: jest.fn().mockResolvedValue({}),
  saveSetting: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../src/services/accountSyncService', () => ({
  getValidGoogleIdTokenSilently: jest.fn().mockResolvedValue(null),
}));

jest.mock('../modules/music-player-bridge', () => ({
  sendMusicRemoteCommand: jest.fn().mockResolvedValue({ success: true, mode: 'warm' }),
  getMusicPlaybackState: jest.fn().mockResolvedValue({
    hasTrack: false,
    title: '',
    artist: '',
    isPlaying: false,
    timestamp: 0,
  }),
  addMusicPlaybackStateListener: jest.fn().mockReturnValue({ remove: jest.fn() }),
  isMusicBridgeAvailable: jest.fn().mockReturnValue(true),
  isMusicPlayerInstalled: jest.fn().mockReturnValue(true),
}));

describe('musicSyncService & useMusicSyncStore', () => {
  const mockGetSettings = getSettings as jest.Mock;
  const mockSaveSetting = saveSetting as jest.Mock;
  const mockGetToken = getValidGoogleIdTokenSilently as jest.Mock;
  const mockSendCommand = sendMusicRemoteCommand as jest.Mock;
  const mockGetPlaybackState = getMusicPlaybackState as jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetSettings.mockResolvedValue({});
    mockGetToken.mockResolvedValue(null);
    mockSendCommand.mockResolvedValue({ success: true, mode: 'warm' });
    mockGetPlaybackState.mockResolvedValue({
      hasTrack: false,
      title: '',
      artist: '',
      isPlaying: false,
      timestamp: 0,
    });
    useMusicSyncStore.setState({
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
      nowPlaying: null,
    });
  });

  test('mergeWithBuiltinPlaylists preserves builtin order, deduplicates, and prefers cloud metadata', () => {
    const cloud: SyncedPlaylistItem[] = [
      { id: 'custom_1', name: 'Workout Mix', type: 'custom', trackCount: 24, updatedAt: 1000 },
      { id: 'favorites', name: 'お気に入り', type: 'builtin', trackCount: 15, updatedAt: 2000 },
      { id: 'all', name: '全曲', type: 'builtin', trackCount: 120, updatedAt: 2000 },
      { id: 'custom_1', name: 'Workout Mix v2', type: 'custom', trackCount: 25, updatedAt: 3000 },
    ];

    const merged = mergeWithBuiltinPlaylists(cloud);
    expect(merged.map((p) => p.id)).toEqual([
      'favorites',
      'all',
      'recents',
      'top_tracks',
      'custom_1',
    ]);
    expect(merged[0].trackCount).toBe(15);
    expect(merged[1].trackCount).toBe(120);
    expect(merged[4].name).toBe('Workout Mix v2');
    expect(merged[4].trackCount).toBe(25);
  });

  test('mergeWithBuiltinPlaylists returns 4 defaults when cloud array is empty', () => {
    const merged = mergeWithBuiltinPlaylists([]);
    expect(merged).toHaveLength(4);
    expect(merged.map((p) => p.id)).toEqual(['favorites', 'all', 'recents', 'top_tracks']);
  });

  test('loadCachedMusicSyncState restores cached playlists, selection, and shuffle from SQLite settings', async () => {
    const cachedList: SyncedPlaylistItem[] = [
      ...DEFAULT_BUILTIN_PLAYLISTS,
      { id: 'pl_leg', name: 'Leg Day', type: 'custom', trackCount: 12, updatedAt: 500 },
    ];
    mockGetSettings.mockResolvedValueOnce({
      [SETTING_MUSIC_CACHED_PLAYLISTS]: JSON.stringify(cachedList),
      [SETTING_MUSIC_SELECTED_PLAYLIST_ID]: 'pl_leg',
      [SETTING_MUSIC_SELECTED_PLAYLIST_NAME]: 'Leg Day',
      [SETTING_MUSIC_SHUFFLE_ENABLED]: 'true',
      [SETTING_MUSIC_PLAYLISTS_UPDATED_AT]: '2026-12-09T00:00:00.000Z',
    });

    const state = await loadCachedMusicSyncState();
    expect(state.selectedPlaylistId).toBe('pl_leg');
    expect(state.selectedPlaylistName).toBe('Leg Day');
    expect(state.shuffle).toBe(true);
    expect(state.lastSyncedAt).toBe('2026-12-09T00:00:00.000Z');
    expect(state.playlists.find((p) => p.id === 'pl_leg')?.trackCount).toBe(12);
  });

  test('fetchMusicPlaylistsFromCloud returns not_signed_in fallback when idToken is missing', async () => {
    mockGetToken.mockResolvedValueOnce(null);

    const res = await fetchMusicPlaylistsFromCloud();
    expect(res.success).toBe(false);
    expect(res.reason).toBe('not_signed_in');
    expect(res.playlists).toHaveLength(4);
  });

  test('fetchMusicPlaylistsFromCloud fetches, merges, and caches cloud playlists', async () => {
    mockGetToken.mockResolvedValueOnce('mock_id_token');
    const originalFetch = global.fetch;
    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        updatedAt: '2026-12-09T01:00:00.000Z',
        playlists: [
          { id: 'favorites', name: 'お気に入り', type: 'builtin', trackCount: 9, updatedAt: 100 },
          { id: 'pl_pump', name: 'Pump Up', type: 'custom', trackCount: 18, updatedAt: 200 },
        ],
      }),
    }) as any;

    try {
      const res = await fetchMusicPlaylistsFromCloud();
      expect(res.success).toBe(true);
      expect(res.updatedAt).toBe('2026-12-09T01:00:00.000Z');
      expect(res.playlists.some((p) => p.id === 'pl_pump')).toBe(true);
      expect(mockSaveSetting).toHaveBeenCalledWith(
        SETTING_MUSIC_CACHED_PLAYLISTS,
        expect.stringContaining('pl_pump')
      );
      expect(mockSaveSetting).toHaveBeenCalledWith(
        SETTING_MUSIC_PLAYLISTS_UPDATED_AT,
        '2026-12-09T01:00:00.000Z'
      );
    } finally {
      global.fetch = originalFetch;
    }
  });

  test('useMusicSyncStore selects playlist, toggles shuffle, and dispatches remote commands', async () => {
    const customItem: SyncedPlaylistItem = {
      id: 'pl_hiit',
      name: 'HIIT Beats',
      type: 'custom',
      trackCount: 10,
      updatedAt: 123,
    };

    await useMusicSyncStore.getState().selectPlaylist(customItem);
    await useMusicSyncStore.getState().toggleShuffle();

    expect(useMusicSyncStore.getState().selectedPlaylistId).toBe('pl_hiit');
    expect(useMusicSyncStore.getState().shuffle).toBe(true);

    const playResult = await useMusicSyncStore.getState().playSelectedPlaylist();
    expect(playResult).toEqual({ success: true, mode: 'warm' });
    expect(mockSendCommand).toHaveBeenCalledWith({
      command: 'play_playlist',
      playlistId: 'pl_hiit',
      shuffle: true,
    });

    await useMusicSyncStore.getState().sendControlCommand('next');
    expect(mockSendCommand).toHaveBeenCalledWith({ command: 'next' });
  });

  test('handleQuickButtonPress sends play_playlist when no active track is playing', async () => {
    await useMusicSyncStore.getState().handleQuickButtonPress();

    expect(mockSendCommand).toHaveBeenCalledWith({
      command: 'play_playlist',
      playlistId: 'favorites',
      shuffle: false,
    });
  });

  test('handleQuickButtonPress sends toggle and optimistically flips isPlaying when track is active', async () => {
    useMusicSyncStore.getState().setNowPlaying({
      hasTrack: true,
      title: 'Workout Anthem',
      artist: 'Artist A',
      isPlaying: true,
      timestamp: 1000,
    });

    await useMusicSyncStore.getState().handleQuickButtonPress();

    expect(mockSendCommand).toHaveBeenCalledWith({ command: 'toggle' });
    expect(useMusicSyncStore.getState().nowPlaying?.isPlaying).toBe(false);
  });

  test('handleQuickButtonPress does not double-flip if broadcast already updated nowPlaying', async () => {
    useMusicSyncStore.getState().setNowPlaying({
      hasTrack: true,
      title: 'Workout Anthem',
      artist: 'Artist A',
      isPlaying: true,
      timestamp: 1000,
    });

    mockSendCommand.mockImplementationOnce(async () => {
      useMusicSyncStore.getState().setNowPlaying({
        hasTrack: true,
        title: 'Workout Anthem',
        artist: 'Artist A',
        isPlaying: false,
        timestamp: 1200,
      });
      return { success: true, mode: 'warm' };
    });

    await useMusicSyncStore.getState().handleQuickButtonPress();

    expect(useMusicSyncStore.getState().nowPlaying?.isPlaying).toBe(false);
    expect(useMusicSyncStore.getState().nowPlaying?.timestamp).toBe(1200);
  });

  test('setNowPlaying ignores stale timestamps and refreshPlaybackState updates state', async () => {
    useMusicSyncStore.getState().setNowPlaying({
      hasTrack: true,
      title: 'Current Song',
      artist: 'Artist B',
      isPlaying: true,
      timestamp: 2000,
    });

    useMusicSyncStore.getState().setNowPlaying({
      hasTrack: true,
      title: 'Old Song',
      artist: 'Artist A',
      isPlaying: false,
      timestamp: 1500,
    });

    expect(useMusicSyncStore.getState().nowPlaying?.title).toBe('Current Song');

    mockGetPlaybackState.mockResolvedValueOnce({
      hasTrack: true,
      title: 'Refreshed Song',
      artist: 'Artist C',
      isPlaying: false,
      timestamp: 3000,
    });

    await useMusicSyncStore.getState().refreshPlaybackState();
    expect(useMusicSyncStore.getState().nowPlaying?.title).toBe('Refreshed Song');
    expect(useMusicSyncStore.getState().nowPlaying?.isPlaying).toBe(false);
  });
});
