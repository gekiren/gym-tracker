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
  version: '2.3.100',
  title: {
    ja: '📊 マイルーティン使用中の前回比較機能を追加',
    en: '📊 Added Previous Same-Routine Comparison During Workouts',
  },
  notes: {
    ja: [
      'マイ ルーティンでトレーニング中に、前回の同じルーティン実施時と比べた「完了済み種目の前回比」および「全体進捗」を画面上部で確認できるようにしました。',
      'バナーや各種目の前回ラインをタップすると、全種目・セット別・実効1RM差分・前回メモを一覧できる詳細比較モーダルが開きます。',
      'ワークアウト完了画面にも、前回同じマイ ルーティンとの総ボリューム・所要時間・種目別増減サマリーを追加しました。',
    ],
    en: [
      'Added a live comparison banner at the top of active My Routine workouts showing completed-exercise volume deltas and overall progress against your last run of the same routine.',
      'Added an inline previous-routine summary strip on each exercise card and a detailed comparison modal covering sets, Effective 1RM deltas, and previous notes.',
      'Added a routine comparison summary card on the workout completion screen for total volume, duration, and per-exercise changes.',
    ],
  },
};
