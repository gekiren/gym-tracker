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
  version: '2.3.79',
  title: {
    ja: '❤️ 新機能：BLE心拍センサー連携＆自動接続',
    en: '❤️ New: BLE Heart Rate Sensor & Auto-Connect',
  },
  notes: {
    ja: [
      'Google Fitbit Air などのBluetooth心拍計から、ワークアウト中のリアルタイム心拍数をヘッダーに表示・記録できるようになりました。',
      '一度接続した心拍センサーは、次回のワークアウトタイマー開始時に自動で再接続されます。',
    ],
    en: [
      'Added real-time BLE heart rate display & logging during workouts (Google Fitbit Air and standard BLE HR monitors).',
      'Previously connected sensors now automatically reconnect when the workout timer starts.',
    ],
  },
};
