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
  version: '2.3.97',
  title: {
    ja: '🍳 自炊メニュー・レシピ機能を追加',
    en: '🍳 Added Home-Cooking Recipes & Portion Adjustment',
  },
  notes: {
    ja: [
      '栄養管理画面に「🍳 自炊メニュー・レシピ」を追加し、食材や調味料の分量を毎回調整して簡単に記録できるようになりました。',
      'レシピカードや詳細画面から「📖 作り方（手順）」をすぐ確認でき、調理中の画面消灯防止にも対応しています。',
      '定番食材・調味料カタログからの1タップ追加や、AIによる材料・作り方の下書き入力も利用できます。',
    ],
    en: [
      'Added Home-Cooking Recipes to Nutrition Management so you can adjust ingredient and seasoning amounts per meal before logging.',
      'Quickly view step-by-step cooking instructions with an optional keep-screen-awake toggle while cooking.',
      'Added a built-in ingredient & seasoning catalog and AI recipe drafting support.',
    ],
  },
};
