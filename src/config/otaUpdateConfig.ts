export interface OTAUpdateConfig {
  version: string;
  title: {
    ja: string;
    en: string;
  };
  notes: {
    ja: string[];
    en: string[];
  };
}

export const CURRENT_OTA_CONFIG: OTAUpdateConfig = {
  version: '2.3.91',
  title: {
    ja: '🎵 音楽プレイリスト・曲名タップ再生対応',
    en: '🎵 Tap-to-Play for Playlists & Now Playing',
  },
  notes: {
    ja: [
      'ワークアウト画面の音楽連携モーダルにて、一覧のプレイリスト名や再生中の曲名エリアをタップした際にもそのまま再生・一時停止を切り替えられるようにしました。',
    ],
    en: [
      'You can now tap any playlist row or the Now Playing track card inside the workout music modal to start playback or toggle play/pause directly.',
    ],
  },
};
