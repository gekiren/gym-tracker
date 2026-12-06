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
  version: '2.3.80',
  title: {
    ja: '🛠️ ボリューム表示の修正',
    en: '🛠️ Volume Display Fix',
  },
  notes: {
    ja: [
      '小数点を含む重量で記録した際に、ボリューム表示が長い小数（例: 3073.2000000000003）になって文字が小さく崩れる不具合を修正しました。',
      'ワークアウト記録画面のボリューム表示を見やすい2行レイアウトに調整しました。',
    ],
    en: [
      'Fixed an issue where decimal weights caused floating-point artifacts (e.g., 3073.2000000000003) and shrunk volume text.',
      'Improved the volume display layout on active workout cards for better readability.',
    ],
  },
};
