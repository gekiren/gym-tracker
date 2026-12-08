import { Alert } from 'react-native';
import * as Haptics from 'expo-haptics';
import { MusicRemoteCommandResult } from '../../modules/music-player-bridge';

/**
 * 音楽プレイヤーへのリモートコマンド実行結果に応じた触覚フィードバック・エラー案内を行う
 */
export function handleMusicCommandFeedback(
  result: MusicRemoteCommandResult,
  t: (key: string) => string
): boolean {
  if (result.success) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    return true;
  }

  if (result.mode === 'not_installed') {
    Alert.alert(
      t('ui.music_sync.alert_not_installed_title'),
      t('ui.music_sync.alert_not_installed_body')
    );
    return false;
  }

  if (result.mode === 'unavailable') {
    Alert.alert(
      t('ui.music_sync.alert_unavailable_title'),
      t('ui.music_sync.alert_unavailable_body')
    );
    return false;
  }

  Alert.alert(
    t('ui.music_sync.alert_error_title'),
    result.error || t('ui.music_sync.alert_error_body')
  );
  return false;
}
