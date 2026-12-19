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
  version: '2.3.102',
  title: {
    ja: '❤️ セット別心拍指標と心拍回復幅の記録に対応',
    en: '❤️ Per-Set Heart Rate Metrics & Recovery Delta',
  },
  notes: {
    ja: [
      'ワークアウト全体の最低心拍数、およびセットごとの心拍指標（休憩終了時・セット終了時・回復幅・平均・最大・最低）を記録できるようになりました。',
      'ワークアウト完了画面・履歴詳細画面・Obsidianエクスポートで上記の心拍指標を確認できます。',
    ],
    en: [
      'Added recording for session min heart rate and per-set heart rate metrics (rest-end, set-end, recovery delta, avg, max, min).',
      'Displayed the new heart rate metrics on the workout completion screen, history details screen, and Obsidian export.',
    ],
  },
};
