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
  version: '2.3.106',
  title: {
    ja: '🔄 GoogleドライブAI連携の同期整合性と自動回復を強化',
    en: '🔄 Improved Google Drive AI Sync Consistency & Auto-Recovery',
  },
  notes: {
    ja: [
      'trainer_context_summary.md と app_records_export.json に共通のスナップショットID・更新リビジョン・対象期間・最新ワークアウト日を付与し、同一時点のデータから同期されるようにしました。',
      'オフラインや片側アップロード失敗、アプリ再起動、日付変更後も自動で再試行・整合性回復を行うようにし、体組成更新・目標設定・Health Connect水分取り込み等の変更通知漏れも解消しました。',
    ],
    en: [
      'Added shared snapshotId, revision, date period, and latest workout date metadata to both trainer_context_summary.md and app_records_export.json so they always reflect the same snapshot.',
      'Persisted dirty/retry state across offline errors, partial upload failures, app restarts, and date rollovers, and fixed missing sync triggers for body updates, goals, and Health Connect hydration imports.',
    ],
  },
};
