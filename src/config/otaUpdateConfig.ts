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
  version: '2.3.105',
  title: {
    ja: '🗂️ Obsidian日別ノートの年/月（YYYY/MM）階層整理に対応',
    en: '🗂️ YYYY/MM Folder Organization for Obsidian Daily Notes',
  },
  notes: {
    ja: [
      'デイリー・ワークアウト・Health・水分・時間・習慣・食事の日別ノートを YYYY/MM フォルダ階層に自動保存するようにしました。',
      '種目・ルーティン・AIプロフィールはこれまで通りルート直下で管理し、既存のフラット配置Healthノートも埋め込みリンク対象として引き続き認識します。',
    ],
    en: [
      'Organized daily Obsidian exports (Daily, Workouts, Health, Water, Time, Habits, Nutrition) into YYYY/MM subfolders.',
      'Exercises, Routines, and AI Profile remain flat, and legacy flat Health notes continue to be detected for daily note embeds.',
    ],
  },
};
