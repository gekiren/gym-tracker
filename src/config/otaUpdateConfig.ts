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
  version: '2.3.82',
  title: {
    ja: '🎵 音楽プレイヤー連携・ワンボタン再生を追加',
    en: '🎵 Music Player Sync & One-Tap Playback',
  },
  notes: {
    ja: [
      'ワークアウト画面から音楽プレイヤーを画面遷移なしでワンボタン再生・操作できるようになりました。',
      'プレイリスト選択・シャッフル切替・クラウド同期に対応した専用モーダルを追加しました（連携機能の利用には最新Androidビルドが必要です）。',
    ],
    en: [
      'Added one-tap music playback and remote controls directly on the active workout screen without switching apps.',
      'Added a playlist selector modal with shuffle toggle and cloud playlist sync (requires the latest Android native build).',
    ],
  },
};
