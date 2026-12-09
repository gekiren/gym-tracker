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
  version: '2.3.85',
  title: {
    ja: '🐛 ダッシュボード表示の調整',
    en: '🐛 Dashboard Display Refinement',
  },
  notes: {
    ja: [
      'ダッシュボードの筋トレブロックに表示されていたデバッグ用スイッチを非表示にしました。',
    ],
    en: [
      'Hidden the debug switch that was displayed in the Workout block on the dashboard.',
    ],
  },
};
