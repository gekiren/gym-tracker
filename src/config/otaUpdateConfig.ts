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
  version: '2.3.94',
  title: {
    ja: '📝 Obsidian体組成出力の周径維持 ＆ 算出元出力に対応',
    en: '📝 Preserve Circumferences & Source Label in Obsidian Export',
  },
  notes: {
    ja: [
      'Obsidianへの一括・定時エクスポート時にも、身長・首回り・ウエスト・ヒップ・手首・足首（cm）が消えずに出力されるよう統一しました。',
      'リアルタイム出力・一括出力の両方で体組成の算出元（navy_calc 等）を出力するようにしました。',
    ],
    en: [
      'Unified batch/scheduled Obsidian exports to include height and circumference measurements (neck, waist, hip, wrist, ankle).',
      'Added the data source label (e.g., navy_calc) to both real-time and batch Obsidian body composition exports.',
    ],
  },
};
