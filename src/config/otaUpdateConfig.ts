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
  version: '2.3.92',
  title: {
    ja: '⚖️ AI体組成のHealth Connect自動連携 ＆ 同期期間選択に対応',
    en: '⚖️ Auto-Sync AI Body Metrics to Health Connect & Period Selector',
  },
  notes: {
    ja: [
      'Google Drive AI連携から反映された体重・体脂肪率などの体組成データを、設定ON時に自動でHealth Connectへ書き込むようにしました。',
      'Health Connect連携画面の手動一括書き込みにて、対象期間を「7日 / 30日 / 90日 / 全期間」から選択できるようにしました。',
    ],
    en: [
      'Body composition entries applied via Google Drive AI proposals now automatically write to Health Connect when auto-write is enabled.',
      'Added a selectable date range (7 days / 30 days / 90 days / All time) for manual Health Connect batch writes.',
    ],
  },
};
