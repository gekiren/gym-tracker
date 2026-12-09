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

interface NativeMusicPlayerBridge {
  isMusicPlayerInstalled(): boolean;
  sendRemoteCommand(
    command: string,
    playlistId: string | null,
    shuffle: boolean
  ): Promise<MusicRemoteCommandResult>;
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
