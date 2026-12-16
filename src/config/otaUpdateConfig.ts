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
  version: '2.3.98',
  title: {
    ja: '🤖 自炊レシピ＆マイ ルーティンの外部AI双方向連携を追加',
    en: '🤖 Two-Way External AI Sync for Recipes & My Routines',
  },
  notes: {
    ja: [
      '栄養管理の「自炊レシピ」について、GoogleドライブAI双方向同期でのデータ共有と提案読み込みに対応しました。',
      '自炊レシピ管理画面とワークアウト「マイ ルーティン」画面から、外部AIへ現在の登録内容＋専用プロンプトを共有し、提案JSONを直接読み込めるようになりました。',
      'マイ ルーティンの外部AI連携で %1RM 指定・ウォームアップセット・削除アクションにも対応しました。',
    ],
    en: [
      'Added home-cooking recipe export and proposal import support to Google Drive two-way AI sync.',
      'Added direct External AI share & JSON proposal import dialogs inside both Home-Cooking Recipes and My Routines screens.',
      'Enhanced workout routine AI sync to preserve %1RM targets, warmup sets, and delete actions.',
    ],
  },
};
