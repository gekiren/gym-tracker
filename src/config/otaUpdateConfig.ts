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
  version: '2.3.81',
  title: {
    ja: '🛠️ ワークアウト画面のヘッダー・バーベル計算機改善',
    en: '🛠️ Active Workout Header & Plate Calculator Improvements',
  },
  notes: {
    ja: [
      '休憩中に心拍数バッジの横幅が広がらないようサイズを固定し、「戻る・心拍数・経過時間」の間の余白を調整しました。',
      'バーベル計算機アイコンをバーベル種目カード内のメモアイコン左側に移動し、該当種目のセットへスムーズに反映できるようにしました。',
    ],
    en: [
      'Fixed the heart rate badge width during rest timers and added proper spacing between Back, Heart Rate, and Elapsed Time.',
      'Moved the plate calculator icon next to the note icon on barbell exercise cards for quicker access per exercise.',
    ],
  },
};
