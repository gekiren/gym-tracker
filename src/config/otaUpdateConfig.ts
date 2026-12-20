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
  version: '2.3.104',
  title: {
    ja: '🛡️ Obsidian連携の重複ファイル防止と差分スキップに対応',
    en: '🛡️ Obsidian Deduplication & Diff-Skip Sync',
  },
  notes: {
    ja: [
      'Obsidianへの書き出し処理を直列化し、同時実行やUnicode正規化差による「(1)」重複ファイルの作成を防止しました。',
      '既存ノートと内容が変わっていないファイルは上書きをスキップするよう改善し、Syncthing等の再同期・競合を大幅に減らしました。',
      '一括エクスポート結果に「変更なしスキップ件数」を表示するようにしました。',
    ],
    en: [
      'Serialized Obsidian SAF write operations and normalized file names to prevent "(1)" duplicate files caused by concurrent writes or Unicode differences.',
      'Skipped overwriting files whose contents are unchanged to reduce unnecessary re-syncing and conflicts with tools like Syncthing.',
      'Added unchanged skipped file counts to the bulk export summary.',
    ],
  },
};
