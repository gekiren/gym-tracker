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
  version: '2.3.95',
  title: {
    ja: '✨ 広告の廃止 ＆ 画面表示の改善',
    en: '✨ Ad Removal & UI Improvements',
  },
  notes: {
    ja: [
      'アプリ内の広告表示を廃止し、より快適にご利用いただけるようになりました。',
      '食事チャット解析エラー時のデバッグ表示をステージング環境のみに整理しました。',
    ],
    en: [
      'Removed all in-app advertisements for a cleaner and faster experience.',
      'Restricted AI debug log copy button on meal chat errors to staging/dev builds.',
    ],
  },
};
