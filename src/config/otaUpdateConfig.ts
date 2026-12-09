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
  version: '2.3.87',
  title: {
    ja: '📊 1RM%表示 ＆ ルーティンの%重量設定',
    en: '📊 1RM% Display & %1RM Routine Weights',
  },
  notes: {
    ja: [
      'ワークアウト画面およびルーティン編集画面で、入力した重量が過去最大1RM（種目×スタンス別）の何%かを重量欄の下に表示できるようになりました。',
      'ルーティン編集画面で種目ごとに「%1RM」入力へ切り替えられるようになり、ワークアウト開始時にその時点のスタンス別1RMと重量ステップ設定に沿った重量が自動入力されます。',
      '設定の「記録項目のカスタマイズ」に「1RM比（%）表示」の切り替えスイッチを追加しました。',
    ],
    en: [
      'Added stance-specific % of 1RM display beneath the weight field in both active workouts and the routine editor.',
      'Added a per-exercise %1RM mode in the routine editor that calculates starting weights at workout launch based on your current stance 1RM and weight step settings.',
      'Added a dedicated "1RM Percentage (%)" toggle under Customize Tracking Fields in Settings.',
    ],
  },
};
