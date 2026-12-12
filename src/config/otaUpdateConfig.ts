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
  version: '2.3.89',
  title: {
    ja: '🏋️ バーベル・スーパーセット用プレート計算機能を追加',
    en: '🏋️ Barbell Superset Plate Calculator',
  },
  notes: {
    ja: [
      'プレート計算機に「スーパーセット」モードを追加し、2つの重量間でプレートの付け外し枚数が最小になる組み合わせを自動算出できるようにしました。',
      'バーの内側に付けたままにする共通プレートと、切り替え時に着脱する外側プレートをガイドとバー図で分かりやすく表示します。',
    ],
    en: [
      'Added a Superset mode to the Plate Calculator to find the plate setup requiring the fewest plate changes between two weights.',
      'Displays both the plates to keep on the bar and the outer plates to attach/remove per switch with visual bar previews.',
    ],
  },
};
