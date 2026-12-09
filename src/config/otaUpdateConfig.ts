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
  version: '2.3.86',
  title: {
    ja: '🏋️ ルーティン編集画面の操作性向上',
    en: '🏋️ Routine Editor Improvements',
  },
  notes: {
    ja: [
      'ルーティン編集画面で登録済み種目の順番を上下ボタンで変更できるようになりました。',
      'ルーティン編集画面でもワークアウト中と同様に、重量・回数・RPE・トレッドミル数値を左右スワイプで変更できるようになりました。',
    ],
    en: [
      'Added up/down buttons in the routine editor to reorder exercises.',
      'Enabled horizontal swipe adjustment for weight, reps, RPE, and treadmill values in the routine editor, matching active workout controls.',
    ],
  },
};
