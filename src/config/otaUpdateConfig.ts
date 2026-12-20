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
  version: '2.3.103',
  title: {
    ja: '🛠️ Obsidian連携の書き込みエラー表示を改善',
    en: '🛠️ Improved Obsidian Write Error Reporting',
  },
  notes: {
    ja: [
      'Obsidian Vaultへの書き込み失敗（フォルダ権限の失効など）が起きた際に、エラー内容と再選択の案内を表示・記録するよう改善しました。',
      '手動同期で「本日同期するログがない場合」と「書き込みに失敗した場合」を明確に区別して表示するようにしました。',
    ],
    en: [
      'Improved Obsidian sync to record and display clear error details with a folder re-selection prompt when SAF write fails (e.g., revoked permissions).',
      'Manual sync now clearly distinguishes between having no logs for today and write failures.',
    ],
  },
};
