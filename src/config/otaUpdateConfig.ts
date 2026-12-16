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
  version: '2.3.96',
  title: {
    ja: '✨ ワークアウト完了画面のUI改善',
    en: '✨ Workout Completion UI Improvements',
  },
  notes: {
    ja: [
      'ワークアウト完了画面の「獲得経験値 ＆ クラス進捗」カードに、総合・筋トレクラスの進捗バー表示を追加しました。',
      'ワークアウト完了画面下部の不要なメッセージ欄を削除し、画面を見やすく整理しました。',
    ],
    en: [
      'Added progress bars for Overall and Workout classes in the Experience & Class card on the workout completion screen.',
      'Removed the redundant message box on the workout completion screen for a cleaner layout.',
    ],
  },
};
