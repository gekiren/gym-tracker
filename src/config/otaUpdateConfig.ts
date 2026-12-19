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
  version: '2.3.101',
  title: {
    ja: '📈 負荷1RMへの名称変更とセット数係数テーブルを導入',
    en: '📈 Renamed to Load 1RM & Added Set-Count Coefficient Table',
  },
  notes: {
    ja: [
      '実効1RMの名称を「負荷1RM」に変更しました。',
      '負荷1RMにセット数係数テーブルを導入し、3セットをピークとした評価に調整しました。',
    ],
    en: [
      'Renamed "Effective 1RM" to "Load 1RM".',
      'Updated Load 1RM to use a set-count coefficient table peaking at 3 sets.',
    ],
  },
};
