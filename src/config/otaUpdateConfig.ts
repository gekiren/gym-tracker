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
  version: '2.3.84',
  title: {
    ja: '📝 ルーティン編集の利便性向上',
    en: '📝 Routine Editor Enhancement',
  },
  notes: {
    ja: [
      'マイルーティンの編集・作成中に種目名をタップして、その種目の過去履歴や自己ベスト画面へ直接アクセスできるようになりました。',
    ],
    en: [
      'You can now tap an exercise name while editing or creating a routine to open its exercise history and personal records screen.',
    ],
  },
};
