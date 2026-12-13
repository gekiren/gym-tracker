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
  version: '2.3.93',
  title: {
    ja: '📏 米海軍式のサイズ(cm)記録 ＆ 推移グラフ確認に対応',
    en: '📏 US Navy Circumference (cm) Logging & Progression Chart',
  },
  notes: {
    ja: [
      '体組成履歴グラフの指標に「ウエスト (cm)」「首回り (cm)」「ヒップ (cm)」を追加し、日/週/月/年の推移を確認できるようにしました。',
      '米海軍式カードに「サイズ(cm)のみ保存」と「cm推移を見る」を追加し、記録済みcmや前回比を確認できるようにしました。',
    ],
    en: [
      'Added Waist, Neck, and Hip (cm) metrics to the body composition progression chart and history list.',
      'Added "Save cm only" and "View cm trend" actions with recorded cm diff display in the US Navy calculator card.',
    ],
  },
};
