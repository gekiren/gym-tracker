import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';

export type MusicRemoteCommand =
  | 'play_playlist'
  | 'toggle'
  | 'pause'
  | 'resume'
  | 'next'
  | 'previous';

export interface MusicRemoteCommandParams {
  command: MusicRemoteCommand;
  playlistId?: string;
  shuffle?: boolean;
}

export type MusicRemoteCommandMode =
  | 'warm'
  | 'cold'
  | 'not_installed'
  | 'unavailable'
  | 'error';

export interface MusicRemoteCommandResult {
  success: boolean;
  mode: MusicRemoteCommandMode;
  error?: string;
}

export interface MusicPlaybackState {
  hasTrack: boolean;
  title: string;
  artist: string;
  isPlaying: boolean;
  timestamp: number;
}

export const EMPTY_PLAYBACK_STATE: MusicPlaybackState = {
  hasTrack: false,
  title: '',
  artist: '',
  isPlaying: false,
  timestamp: 0,
};

interface NativeMusicPlayerBridge {
  isMusicPlayerInstalled(): boolean;
  sendRemoteCommand(
    command: string,
    playlistId: string | null,
    shuffle: boolean
  ): Promise<MusicRemoteCommandResult>;
  getPlaybackState?(): Promise<MusicPlaybackState>;
  addListener?(
    eventName: 'onPlaybackStateChanged',
    listener: (event: MusicPlaybackState) => void
  ): { remove: () => void };
}

function normalizePlaybackState(raw: unknown): MusicPlaybackState {
  if (!raw || typeof raw !== 'object') {
    return { ...EMPTY_PLAYBACK_STATE };
  }
  const obj = raw as Record<string, unknown>;
  const title = typeof obj.title === 'string' ? obj.title : '';
  const hasTrack = Boolean(obj.hasTrack) && title.trim().length > 0;
  const timestamp =
    typeof obj.timestamp === 'number' && Number.isFinite(obj.timestamp) ? obj.timestamp : 0;

  return {
    hasTrack,
    title: hasTrack ? title : '',
    artist: hasTrack && typeof obj.artist === 'string' ? obj.artist : '',
    isPlaying: hasTrack ? Boolean(obj.isPlaying) : false,
    timestamp,
  };
}

function getNativeBridge(): NativeMusicPlayerBridge | null {
  if (Platform.OS !== 'android') {
    return null;
  }
  try {
    return requireOptionalNativeModule<NativeMusicPlayerBridge>('MusicPlayerBridge');
  } catch {
    return null;
  }
}

export function isMusicBridgeAvailable(): boolean {
  return getNativeBridge() !== null;
}

export function isMusicPlayerInstalled(): boolean {
  const nativeBridge = getNativeBridge();
  if (!nativeBridge) {
    return false;
  }
  try {
    return Boolean(nativeBridge.isMusicPlayerInstalled());
  } catch {
    return false;
  }
}

export async function sendMusicRemoteCommand(
  params: MusicRemoteCommandParams
): Promise<MusicRemoteCommandResult> {
  const nativeBridge = getNativeBridge();
  if (!nativeBridge) {
    return { success: false, mode: 'unavailable' };
  }

  try {
    const result = await nativeBridge.sendRemoteCommand(
      params.command,
      params.playlistId ?? null,
      Boolean(params.shuffle)
    );
    if (result && typeof result.success === 'boolean' && typeof result.mode === 'string') {
      return result;
    }
    return {
      success: false,
      mode: 'error',
      error: 'Unexpected response from MusicPlayerBridge',
    };
  } catch (err: any) {
    return {
      success: false,
      mode: 'error',
      error: err?.message || 'Failed to invoke MusicPlayerBridge',
    };
  }
}

export async function getMusicPlaybackState(): Promise<MusicPlaybackState> {
  const nativeBridge = getNativeBridge();
  if (!nativeBridge || typeof nativeBridge.getPlaybackState !== 'function') {
    return { ...EMPTY_PLAYBACK_STATE };
  }
  try {
    const raw = await nativeBridge.getPlaybackState();
    return normalizePlaybackState(raw);
  } catch {
    return { ...EMPTY_PLAYBACK_STATE };
  }
}

export function addMusicPlaybackStateListener(
  listener: (state: MusicPlaybackState) => void
): { remove: () => void } {
  const nativeBridge = getNativeBridge();
  if (!nativeBridge || typeof nativeBridge.addListener !== 'function') {
    return { remove: () => {} };
  }
  try {
    const subscription = nativeBridge.addListener('onPlaybackStateChanged', (event) => {
      listener(normalizePlaybackState(event));
    });
    return {
      remove: () => {
        try {
          subscription?.remove?.();
        } catch {}
      },
    };
  } catch {
    return { remove: () => {} };
  }
}
