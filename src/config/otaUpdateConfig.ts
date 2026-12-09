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
  version: '2.3.83',
  title: {
    ja: '🎵 音楽連携強化 v2（再生中表示・マーキー・直接遷移）',
    en: '🎵 Music Sync v2 (Now Playing, Marquee & Deep Links)',
  },
  notes: {
    ja: [
      'ワークアウト画面上部の音楽ボタンに再生中の曲名（横スクロール表示）と再生／一時停止トグルを追加しました。',
      'モーダル内で再生中の曲・アーティスト確認や、音楽アプリのプレイリスト画面への直接ジャンプができるようになりました。',
      'プライバシーポリシーを更新し、Health Connect（ヘルスケア）連携データの取り扱いに関する記載を追加しました。',
    ],
    en: [
      'Added a live Now Playing marquee title and quick play/pause toggle to the active workout music button.',
      'Added Now Playing track details and direct Deep Link buttons to jump straight to playlists in the Music Player app.',
      'Updated the Privacy Policy to include details on Health Connect / Apple Health data handling.',
    ],
  },
};
