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
  version: '2.3.90',
  title: {
    ja: '🏋️ バーベル・スーパーセット用プレート計算 ＆ 結果保持機能',
    en: '🏋️ Barbell Superset Calculator & State Persistence',
  },
  notes: {
    ja: [
      'プレート計算機に「スーパーセット」モードを追加し、2つの重量間でプレートの付け外し枚数が最小になる組み合わせを自動算出できるようにしました。',
      'バーとプレート計算機を閉じたり画面を切り替えたりしても、最後に計算したモード・バー重量・プレートや入力重量を保持し、ワンタップでリセットできる「クリア」ボタンも追加しました。',
    ],
    en: [
      'Added a Superset mode to the Plate Calculator to find the plate setup requiring the fewest plate changes between two weights.',
      'Preserves your last calculated mode, bar weight, plates, and superset inputs across modal closes and app restarts, with a Clear button to reset anytime.',
    ],
  },
};
