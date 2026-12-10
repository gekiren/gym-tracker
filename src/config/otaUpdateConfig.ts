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
  version: '2.3.88',
  title: {
    ja: '✨ 結果画面の操作性改善',
    en: '✨ Improved Workout Summary Navigation',
  },
  notes: {
    ja: [
      'ワークアウト終了時の結果画面で、画面末尾だけでなく画面上部の「戻る」ボタンからもワンタップで戻れるようになりました。',
    ],
    en: [
      'Added a Back button at the top of the workout completion screen so you can exit with a single tap without scrolling to the bottom.',
    ],
  },
};
