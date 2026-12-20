jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
}));

jest.mock('expo-file-system/legacy', () => ({
  deleteAsync: jest.fn(),
  StorageAccessFramework: {
    requestDirectoryPermissionsAsync: jest.fn(),
    readDirectoryAsync: jest.fn(),
    makeDirectoryAsync: jest.fn(),
    readAsStringAsync: jest.fn(),
    writeAsStringAsync: jest.fn(),
    createFileAsync: jest.fn(),
  },
}));

const mockGetSettings = jest.fn();
const mockSaveSetting = jest.fn();

jest.mock('../src/db/database', () => ({
  getDB: jest.fn(),
  getSettings: (...args: any[]) => mockGetSettings(...args),
  saveSetting: (...args: any[]) => mockSaveSetting(...args),
  loadFullWorkoutData: jest.fn(),
  getWaterLogs: jest.fn(),
}));

jest.mock('../src/i18n', () => ({
  __esModule: true,
  default: { t: (key: string) => key },
  translateExercise: (name: string) => name,
  translateStance: (stance: string) => stance,
}));

jest.mock('../src/services/healthService', () => ({
  formatHealthDataToMarkdown: jest.fn(() => ''),
}));

jest.mock('../src/store/settingsStore', () => ({
  useSettingsStore: {
    getState: () => ({ settings: { aiCompanionMemory: '' } }),
  },
}));

import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { format } from 'date-fns';
import { getDB, loadFullWorkoutData } from '../src/db/database';
import { formatHealthDataToMarkdown } from '../src/services/healthService';
import {
  parseScheduleTime,
  shouldRunScheduledObsidianSync,
  requestVaultDirectoryPermission,
  syncLifelogToObsidian,
  syncLifelogToObsidianWithResult,
  exportWorkoutToObsidian,
  exportAllDataToObsidian,
  exportHealthDataToObsidian,
  exportBodyCompositionToObsidian,
  getObsidianSettings,
} from '../src/services/obsidianService';

describe('obsidianService - parseScheduleTime', () => {
  it('parses midnight 00:xx accurately without falling back to 22', () => {
    expect(parseScheduleTime('00:00')).toEqual({
      hours: 0,
      minutes: 0,
      formatted: '00:00',
      isValid: true,
    });
    expect(parseScheduleTime('00:30')).toEqual({
      hours: 0,
      minutes: 30,
      formatted: '00:30',
      isValid: true,
    });
  });

  it('normalizes single-digit hour and parses 23:59', () => {
    expect(parseScheduleTime('7:05')).toEqual({
      hours: 7,
      minutes: 5,
      formatted: '07:05',
      isValid: true,
    });
    expect(parseScheduleTime('23:59')).toEqual({
      hours: 23,
      minutes: 59,
      formatted: '23:59',
      isValid: true,
    });
  });

  it('falls back to 22:00 with isValid=false for invalid strings', () => {
    for (const invalid of ['', 'abc', '24:00', '12:60', '22', '07:5']) {
      expect(parseScheduleTime(invalid)).toEqual({
        hours: 22,
        minutes: 0,
        formatted: '22:00',
        isValid: false,
      });
    }
  });
});

describe('obsidianService - shouldRunScheduledObsidianSync', () => {
  const baseSettings = {
    enabled: true,
    vaultUri: 'content://vault/root',
    syncOnLaunch: false,
    scheduleTime: '22:00',
    lastSyncTimestamp: 0,
  };

  it('returns false when disabled or vaultUri is empty', () => {
    expect(
      shouldRunScheduledObsidianSync({ ...baseSettings, enabled: false }, new Date('2026-12-10T23:00:00'))
    ).toBe(false);
    expect(
      shouldRunScheduledObsidianSync({ ...baseSettings, vaultUri: '' }, new Date('2026-12-10T23:00:00'))
    ).toBe(false);
  });

  it('does NOT sync before scheduled time even if last sync was yesterday', () => {
    const yesterday = new Date('2026-12-09T22:05:00').getTime();
    const morning = new Date('2026-12-10T08:00:00');
    expect(
      shouldRunScheduledObsidianSync({ ...baseSettings, lastSyncTimestamp: yesterday }, morning)
    ).toBe(false);
  });

  it('syncs once current time reaches scheduled time and today schedule has not synced', () => {
    const yesterday = new Date('2026-12-09T22:05:00').getTime();
    const exactTime = new Date('2026-12-10T22:00:00');
    expect(
      shouldRunScheduledObsidianSync({ ...baseSettings, lastSyncTimestamp: yesterday }, exactTime)
    ).toBe(true);

    const morningManual = new Date('2026-12-10T10:00:00').getTime();
    const night = new Date('2026-12-10T22:15:00');
    expect(
      shouldRunScheduledObsidianSync({ ...baseSettings, lastSyncTimestamp: morningManual }, night)
    ).toBe(true);
  });

  it('skips when already synced at or after today scheduled time', () => {
    const todaySynced = new Date('2026-12-10T22:05:00').getTime();
    const later = new Date('2026-12-10T23:30:00');
    expect(
      shouldRunScheduledObsidianSync({ ...baseSettings, lastSyncTimestamp: todaySynced }, later)
    ).toBe(false);
  });

  it('respects 00:30 schedule accurately across midnight', () => {
    const yesterdayNight = new Date('2026-12-09T23:00:00').getTime();
    expect(
      shouldRunScheduledObsidianSync(
        { ...baseSettings, scheduleTime: '00:30', lastSyncTimestamp: yesterdayNight },
        new Date('2026-12-10T00:15:00')
      )
    ).toBe(false);
    expect(
      shouldRunScheduledObsidianSync(
        { ...baseSettings, scheduleTime: '00:30', lastSyncTimestamp: yesterdayNight },
        new Date('2026-12-10T00:45:00')
      )
    ).toBe(true);
  });

  it('throttles foreground sync within 30 minutes on same day when syncOnLaunch is true, but allows across date rollover', () => {
    const tenMinsAgoSameDay = new Date('2026-12-10T11:50:00').getTime();
    expect(
      shouldRunScheduledObsidianSync(
        { ...baseSettings, syncOnLaunch: true, lastSyncTimestamp: tenMinsAgoSameDay },
        new Date('2026-12-10T12:00:00'),
        { trigger: 'foreground' }
      )
    ).toBe(false);

    const thirtyFiveMinsAgoSameDay = new Date('2026-12-10T11:25:00').getTime();
    expect(
      shouldRunScheduledObsidianSync(
        { ...baseSettings, syncOnLaunch: true, lastSyncTimestamp: thirtyFiveMinsAgoSameDay },
        new Date('2026-12-10T12:00:00'),
        { trigger: 'foreground' }
      )
    ).toBe(true);

    const yesterdayLate = new Date('2026-12-09T23:55:00').getTime();
    expect(
      shouldRunScheduledObsidianSync(
        { ...baseSettings, syncOnLaunch: true, lastSyncTimestamp: yesterdayLate },
        new Date('2026-12-10T00:05:00'),
        { trigger: 'foreground' }
      )
    ).toBe(true);
  });
});

describe('obsidianService - platform guards and exportBodyComposition setting', () => {
  const sampleBodyLog = {
    id: 1,
    date: '2026-12-10',
    weight: 70,
    body_fat_rate: 15,
    lbm: 59.5,
    muscle_mass: 34,
    height: null,
    neck: null,
    waist: null,
    hip: null,
    wrist: null,
    ankle: null,
    gender: 'male' as const,
    source: 'manual' as const,
    memo: null,
    created_at: Date.now(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (Platform as any).OS = 'android';
    mockGetSettings.mockResolvedValue({
      obsidian_export_enabled: '1',
      obsidian_vault_uri: 'content://vault/root',
      obsidian_export_health: '1',
      obsidian_export_body_composition: '1',
    });
  });

  it('reads exportBodyComposition setting independently from exportHealth', async () => {
    mockGetSettings.mockResolvedValue({
      obsidian_export_enabled: '1',
      obsidian_vault_uri: 'content://vault/root',
      obsidian_export_health: '0',
      obsidian_export_body_composition: '1',
    });
    const settings = await getObsidianSettings();
    expect(settings.exportHealth).toBe(false);
    expect(settings.exportBodyComposition).toBe(true);
  });

  it('skips exportBodyCompositionToObsidian when exportBodyComposition is disabled', async () => {
    mockGetSettings.mockResolvedValue({
      obsidian_export_enabled: '1',
      obsidian_vault_uri: 'content://vault/root',
      obsidian_export_health: '1',
      obsidian_export_body_composition: '0',
    });
    const result = await exportBodyCompositionToObsidian(sampleBodyLog);
    expect(result).toBe(false);
    expect(FileSystem.StorageAccessFramework.readDirectoryAsync).not.toHaveBeenCalled();
  });

  it('blocks SAF calls cleanly on iOS', async () => {
    (Platform as any).OS = 'ios';

    expect(await requestVaultDirectoryPermission()).toBeNull();
    expect(await syncLifelogToObsidian(true)).toBe(false);
    expect(await exportWorkoutToObsidian(1)).toBe(false);
    expect(await exportHealthDataToObsidian({ date: '2026-12-10' } as any)).toBe(false);
    expect(await exportBodyCompositionToObsidian(sampleBodyLog)).toBe(false);
    await expect(exportAllDataToObsidian()).rejects.toThrow('Android');
    expect(FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync).not.toHaveBeenCalled();
  });

  it('writes circumferences and source label in exportBodyCompositionToObsidian', async () => {
    (FileSystem.StorageAccessFramework.readDirectoryAsync as jest.Mock).mockImplementation(async (uri: string) => {
      if (uri === 'content://vault/root') return ['content://vault/root/TreNote'];
      if (uri === 'content://vault/root/TreNote') return ['content://vault/root/TreNote/Daily'];
      if (uri === 'content://vault/root/TreNote/Daily') return ['content://vault/root/TreNote/Daily/2026'];
      if (uri === 'content://vault/root/TreNote/Daily/2026') return ['content://vault/root/TreNote/Daily/2026/12'];
      return [];
    });
    (FileSystem.StorageAccessFramework.createFileAsync as jest.Mock).mockResolvedValueOnce(
      'content://vault/root/TreNote/Daily/2026/12/TreNote_2026-12-13.md'
    );
    (FileSystem.StorageAccessFramework.writeAsStringAsync as jest.Mock).mockResolvedValueOnce(undefined);

    const ok = await exportBodyCompositionToObsidian({
      ...sampleBodyLog,
      date: '2026-12-13',
      height: 175,
      neck: 38,
      waist: 80,
      hip: 92,
      wrist: 17,
      ankle: 22,
      source: 'navy_calc',
    });

    expect(ok).toBe(true);
    expect(FileSystem.StorageAccessFramework.createFileAsync).toHaveBeenCalledWith(
      'content://vault/root/TreNote/Daily/2026/12',
      'TreNote_2026-12-13.md',
      'text/markdown'
    );
    const writtenText = (FileSystem.StorageAccessFramework.writeAsStringAsync as jest.Mock).mock.calls[0]?.[1] as string;
    expect(writtenText).toContain('## ⚖️ 体組成＆筋肥大限界 (2026-12-13)');
    expect(writtenText).toContain('- 📏 **身長**: 175 cm');
    expect(writtenText).toContain('- 📐 **首回り**: 38 cm');
    expect(writtenText).toContain('- 📐 **ウエスト**: 80 cm');
    expect(writtenText).toContain('- 📐 **ヒップ**: 92 cm');
    expect(writtenText).toContain('- 🦴 **手首最小囲**: 17 cm');
    expect(writtenText).toContain('- 🦴 **足首最小囲**: 22 cm');
    expect(writtenText).toContain('- 🏷️ **算出元**: navy_calc');
  });
});

describe('obsidianService - SAF error reporting', () => {
  const createMockDb = (opts: { waterLogs?: any[] } = {}) => ({
    getAllAsync: jest.fn(async (sql: string) => {
      if (sql.includes('water_logs')) return opts.waterLogs ?? [];
      return [];
    }),
    getFirstAsync: jest.fn(async () => null),
  });

  beforeEach(() => {
    jest.clearAllMocks();
    (Platform as any).OS = 'android';
    mockGetSettings.mockResolvedValue({
      obsidian_export_enabled: '1',
      obsidian_vault_uri: 'content://vault/root',
      obsidian_export_workouts: '1',
      obsidian_export_water: '1',
      obsidian_export_time: '0',
      obsidian_export_habits: '0',
      obsidian_export_routines: '0',
      obsidian_export_nutrition: '0',
      obsidian_export_health: '0',
      obsidian_export_body_composition: '0',
      obsidian_sync_on_launch: '1',
    });
  });

  it('returns no_data without setting error status when there is no log for today', async () => {
    (getDB as jest.Mock).mockReturnValue(createMockDb({ waterLogs: [] }));
    (FileSystem.StorageAccessFramework.readDirectoryAsync as jest.Mock).mockResolvedValue([]);
    (FileSystem.StorageAccessFramework.makeDirectoryAsync as jest.Mock).mockImplementation(
      async (parent: string, name: string) => `${parent}/${name}`
    );

    const result = await syncLifelogToObsidianWithResult(true);

    expect(result).toEqual({ status: 'no_data' });
    expect(mockSaveSetting).not.toHaveBeenCalledWith('obsidian_last_sync_status', 'error');
  });

  it('returns error and persists lastSyncStatus/lastSyncError when SAF write fails', async () => {
    const todayStr = format(new Date(), 'yyyy-MM-dd');
    (getDB as jest.Mock).mockReturnValue(
      createMockDb({
        waterLogs: [{ date: todayStr, timestamp: Date.now(), amount: 500, caffeine: 0 }],
      })
    );
    (FileSystem.StorageAccessFramework.readDirectoryAsync as jest.Mock).mockRejectedValue(
      new Error('SecurityException: Permission denial')
    );

    const result = await syncLifelogToObsidianWithResult(true);

    expect(result.status).toBe('error');
    expect(result.error).toContain('保存先フォルダを再選択してください');
    expect(mockSaveSetting).toHaveBeenCalledWith('obsidian_last_sync_status', 'error');
    expect(mockSaveSetting).toHaveBeenCalledWith(
      'obsidian_last_sync_error',
      expect.stringContaining('SecurityException')
    );
  });

  it('persists error status when exportWorkoutToObsidian fails to write', async () => {
    const todayIso = new Date().toISOString();
    (getDB as jest.Mock).mockReturnValue(createMockDb({ waterLogs: [] }));
    (loadFullWorkoutData as jest.Mock).mockResolvedValue({
      id: 99,
      title: 'Push Day',
      start_time: todayIso,
      exercises: [],
    });
    (FileSystem.StorageAccessFramework.readDirectoryAsync as jest.Mock).mockRejectedValue(
      new Error('Permission revoked')
    );

    const ok = await exportWorkoutToObsidian(99);

    expect(ok).toBe(false);
    expect(mockSaveSetting).toHaveBeenCalledWith('obsidian_last_sync_status', 'error');
    expect(mockSaveSetting).toHaveBeenCalledWith(
      'obsidian_last_sync_error',
      expect.stringContaining('Permission revoked')
    );
  });
});

describe('obsidianService - deduplication, diff-skip, and lock serialization', () => {
  const sampleBodyLog = {
    id: 1,
    date: '2026-12-20',
    weight: 70,
    body_fat_rate: 15,
    lbm: 59.5,
    muscle_mass: 34,
    height: null,
    neck: null,
    waist: null,
    hip: null,
    wrist: null,
    ankle: null,
    gender: 'male' as const,
    source: 'manual' as const,
    memo: null,
    created_at: Date.now(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (Platform as any).OS = 'android';
    (formatHealthDataToMarkdown as jest.Mock).mockReturnValue(
      '## 📊 ヘルスデータレポート (2026-12-20)\n- 🚶 **歩数**: 5000 歩'
    );
    (FileSystem.deleteAsync as jest.Mock).mockResolvedValue(undefined);
    mockGetSettings.mockResolvedValue({
      obsidian_export_enabled: '1',
      obsidian_vault_uri: 'content://vault/root',
      obsidian_export_workouts: '0',
      obsidian_export_exercises: '0',
      obsidian_export_water: '1',
      obsidian_export_time: '0',
      obsidian_export_habits: '0',
      obsidian_export_routines: '0',
      obsidian_export_nutrition: '0',
      obsidian_export_health: '1',
      obsidian_export_body_composition: '1',
      obsidian_sync_on_launch: '1',
    });
  });

  it('skips writeAsStringAsync when existing file content matches (ignoring CRLF vs LF)', async () => {
    const todayStr = '2026-12-20';
    const ts = new Date('2026-12-20T10:00:00').getTime();
    const expectedWaterMd =
      `# 💧 水分補給ログ (${todayStr})\r\n\r\n- **合計**: 500 ml\r\n\r\n| Time | Amount | Caffeine |\r\n|---|---|---|\r\n| 10:00 | 500 ml | 0 mg |\r\n`;

    (getDB as jest.Mock).mockReturnValue({
      getAllAsync: jest.fn(async (sql: string) => {
        if (sql.includes('water_logs')) return [{ date: todayStr, timestamp: ts, amount: 500, caffeine: 0 }];
        return [];
      }),
      getFirstAsync: jest.fn(async () => null),
    });

    (FileSystem.StorageAccessFramework.readDirectoryAsync as jest.Mock).mockImplementation(async (uri: string) => {
      if (uri === 'content://vault/root') return ['content://vault/root/TreNote'];
      if (uri === 'content://vault/root/TreNote') return ['content://vault/root/TreNote/Water'];
      if (uri === 'content://vault/root/TreNote/Water') return ['content://vault/root/TreNote/Water/2026'];
      if (uri === 'content://vault/root/TreNote/Water/2026') return ['content://vault/root/TreNote/Water/2026/12'];
      if (uri === 'content://vault/root/TreNote/Water/2026/12') {
        return [`content://vault/root/TreNote/Water/2026/12/${todayStr}_water.md`];
      }
      return [];
    });
    (FileSystem.StorageAccessFramework.readAsStringAsync as jest.Mock).mockResolvedValue(expectedWaterMd);
    (FileSystem.StorageAccessFramework.writeAsStringAsync as jest.Mock).mockResolvedValue(undefined);
    (FileSystem.StorageAccessFramework.makeDirectoryAsync as jest.Mock).mockImplementation(
      async (parent: string, name: string) => `${parent}/${name}`
    );
    (FileSystem.StorageAccessFramework.createFileAsync as jest.Mock).mockImplementation(
      async (parent: string, name: string) => `${parent}/${name}`
    );

    const res = await exportAllDataToObsidian();

    expect(res.failCount).toBe(0);
    expect(res.skippedCount).toBeGreaterThanOrEqual(1);
    const waterWrites = (FileSystem.StorageAccessFramework.writeAsStringAsync as jest.Mock).mock.calls.filter(
      (call) => String(call[0]).includes('_water.md')
    );
    expect(waterWrites).toHaveLength(0);
    expect(FileSystem.StorageAccessFramework.writeAsStringAsync).toHaveBeenCalledTimes(1); // daily note only
    expect(FileSystem.StorageAccessFramework.createFileAsync).toHaveBeenCalledWith(
      'content://vault/root/TreNote/Daily/2026/12',
      `TreNote_${todayStr}.md`,
      'text/markdown'
    );
  });

  it('writes existing file only when content differs', async () => {
    const todayStr = '2026-12-20';
    const ts = new Date('2026-12-20T10:00:00').getTime();

    (getDB as jest.Mock).mockReturnValue({
      getAllAsync: jest.fn(async (sql: string) => {
        if (sql.includes('water_logs')) return [{ date: todayStr, timestamp: ts, amount: 750, caffeine: 0 }];
        return [];
      }),
      getFirstAsync: jest.fn(async () => null),
    });

    (FileSystem.StorageAccessFramework.readDirectoryAsync as jest.Mock).mockImplementation(async (uri: string) => {
      if (uri === 'content://vault/root') return ['content://vault/root/TreNote'];
      if (uri === 'content://vault/root/TreNote') return ['content://vault/root/TreNote/Water'];
      if (uri === 'content://vault/root/TreNote/Water') return ['content://vault/root/TreNote/Water/2026'];
      if (uri === 'content://vault/root/TreNote/Water/2026') return ['content://vault/root/TreNote/Water/2026/12'];
      if (uri === 'content://vault/root/TreNote/Water/2026/12') {
        return [`content://vault/root/TreNote/Water/2026/12/${todayStr}_water.md`];
      }
      return [];
    });
    (FileSystem.StorageAccessFramework.readAsStringAsync as jest.Mock).mockResolvedValue('old content');
    (FileSystem.StorageAccessFramework.writeAsStringAsync as jest.Mock).mockResolvedValue(undefined);
    (FileSystem.StorageAccessFramework.makeDirectoryAsync as jest.Mock).mockImplementation(
      async (parent: string, name: string) => `${parent}/${name}`
    );
    (FileSystem.StorageAccessFramework.createFileAsync as jest.Mock).mockImplementation(
      async (parent: string, name: string) => `${parent}/${name}`
    );

    const res = await exportAllDataToObsidian();

    expect(res.failCount).toBe(0);
    expect(res.details.waterCount).toBe(1);
    const waterWrites = (FileSystem.StorageAccessFramework.writeAsStringAsync as jest.Mock).mock.calls.filter(
      (call) => String(call[0]).includes('_water.md')
    );
    expect(waterWrites).toHaveLength(1);
    expect(waterWrites[0][1]).toContain('750 ml');
  });

  it('matches existing file names across NFC/NFD Unicode normalization differences', async () => {
    const nfcName = 'ガベル.md'.normalize('NFC');
    const nfdName = 'ガベル.md'.normalize('NFD');
    const existingMd =
      '---\ntype: routine\n---\n\n# 🔄 ルーティン: ガベル\n\n## 概要\n- 合計セッション数: 0 回\n';
    mockGetSettings.mockResolvedValue({
      obsidian_export_enabled: '1',
      obsidian_vault_uri: 'content://vault/root',
      obsidian_export_workouts: '0',
      obsidian_export_exercises: '0',
      obsidian_export_water: '0',
      obsidian_export_time: '0',
      obsidian_export_habits: '0',
      obsidian_export_routines: '1',
      obsidian_export_nutrition: '0',
      obsidian_export_health: '0',
      obsidian_export_body_composition: '0',
      obsidian_sync_on_launch: '1',
    });

    (getDB as jest.Mock).mockReturnValue({
      getAllAsync: jest.fn(async () => []),
      getFirstAsync: jest.fn(async (sql: string) => {
        if (sql.includes('routine_tracker_data')) {
          return { value: JSON.stringify([{ name: nfcName.replace('.md', ''), history: [] }]) };
        }
        return null;
      }),
    });

    (FileSystem.StorageAccessFramework.readDirectoryAsync as jest.Mock).mockImplementation(async (uri: string) => {
      if (uri === 'content://vault/root') return ['content://vault/root/TreNote'];
      if (uri === 'content://vault/root/TreNote') return ['content://vault/root/TreNote/Routines'];
      if (uri === 'content://vault/root/TreNote/Routines') {
        return [`content://vault/root/TreNote/Routines/${encodeURIComponent(nfdName)}`];
      }
      return [];
    });
    (FileSystem.StorageAccessFramework.readAsStringAsync as jest.Mock).mockResolvedValue(existingMd);
    (FileSystem.StorageAccessFramework.writeAsStringAsync as jest.Mock).mockResolvedValue(undefined);

    await exportAllDataToObsidian();

    expect(FileSystem.StorageAccessFramework.createFileAsync).not.toHaveBeenCalled();
  });

  it('skips writeAsStringAsync in exportHealthDataToObsidian and exportBodyCompositionToObsidian when section is unchanged', async () => {
    const healthMd = '## 📊 ヘルスデータレポート (2026-12-20)\n- 🚶 **歩数**: 5000 歩';
    const bodyMd = [
      '## ⚖️ 体組成＆筋肥大限界 (2026-12-20)',
      '- ⚖️ **体重**: 70.0 kg',
      '- 📉 **体脂肪率**: 15.0 %',
      '- 💪 **除脂肪体重 (LBM)**: 59.5 kg',
      '- 🧬 **骨格筋量**: 34.0 kg',
      '- 🏷️ **算出元**: manual',
    ].join('\n');

    (FileSystem.StorageAccessFramework.readDirectoryAsync as jest.Mock).mockImplementation(async (uri: string) => {
      if (uri === 'content://vault/root') return ['content://vault/root/TreNote'];
      if (uri === 'content://vault/root/TreNote') {
        return ['content://vault/root/TreNote/Health', 'content://vault/root/TreNote/Daily'];
      }
      if (uri === 'content://vault/root/TreNote/Health') return ['content://vault/root/TreNote/Health/2026'];
      if (uri === 'content://vault/root/TreNote/Health/2026') return ['content://vault/root/TreNote/Health/2026/12'];
      if (uri === 'content://vault/root/TreNote/Health/2026/12') {
        return ['content://vault/root/TreNote/Health/2026/12/2026-12-20_health.md'];
      }
      if (uri === 'content://vault/root/TreNote/Daily') return ['content://vault/root/TreNote/Daily/2026'];
      if (uri === 'content://vault/root/TreNote/Daily/2026') return ['content://vault/root/TreNote/Daily/2026/12'];
      if (uri === 'content://vault/root/TreNote/Daily/2026/12') {
        return ['content://vault/root/TreNote/Daily/2026/12/TreNote_2026-12-20.md'];
      }
      return [];
    });
    (FileSystem.StorageAccessFramework.readAsStringAsync as jest.Mock)
      .mockResolvedValueOnce(healthMd)
      .mockResolvedValueOnce(bodyMd);

    const healthOk = await exportHealthDataToObsidian({ date: '2026-12-20' } as any);
    const bodyOk = await exportBodyCompositionToObsidian(sampleBodyLog);

    expect(healthOk).toBe(true);
    expect(bodyOk).toBe(true);
    expect(FileSystem.StorageAccessFramework.writeAsStringAsync).not.toHaveBeenCalled();
  });

  it('serializes concurrent exportHealthDataToObsidian calls to prevent duplicate createFileAsync', async () => {
    const createdFiles: string[] = [];
    (FileSystem.StorageAccessFramework.readDirectoryAsync as jest.Mock).mockImplementation(async (uri: string) => {
      if (uri === 'content://vault/root') return ['content://vault/root/TreNote'];
      if (uri === 'content://vault/root/TreNote') return ['content://vault/root/TreNote/Health'];
      if (uri === 'content://vault/root/TreNote/Health') return ['content://vault/root/TreNote/Health/2026'];
      if (uri === 'content://vault/root/TreNote/Health/2026') return ['content://vault/root/TreNote/Health/2026/12'];
      if (uri === 'content://vault/root/TreNote/Health/2026/12') {
        // 遅延を入れて並列呼び出し時の競合を再現
        await new Promise((resolve) => setTimeout(resolve, 10));
        return [...createdFiles];
      }
      return [];
    });
    (FileSystem.StorageAccessFramework.createFileAsync as jest.Mock).mockImplementation(
      async (parent: string, name: string) => {
        const uri = `${parent}/${name}`;
        createdFiles.push(uri);
        return uri;
      }
    );
    (FileSystem.StorageAccessFramework.readAsStringAsync as jest.Mock).mockResolvedValue(
      '## 📊 ヘルスデータレポート (2026-12-20)\n- 🚶 **歩数**: 5000 歩'
    );
    (FileSystem.StorageAccessFramework.writeAsStringAsync as jest.Mock).mockResolvedValue(undefined);

    const [ok1, ok2] = await Promise.all([
      exportHealthDataToObsidian({ date: '2026-12-20' } as any),
      exportHealthDataToObsidian({ date: '2026-12-20' } as any),
    ]);

    expect(ok1).toBe(true);
    expect(ok2).toBe(true);
    expect(FileSystem.StorageAccessFramework.createFileAsync).toHaveBeenCalledTimes(1);
    expect(FileSystem.StorageAccessFramework.createFileAsync).toHaveBeenCalledWith(
      'content://vault/root/TreNote/Health/2026/12',
      '2026-12-20_health.md',
      'text/markdown'
    );
    expect(FileSystem.StorageAccessFramework.writeAsStringAsync).toHaveBeenCalledTimes(1);
  });

  it('deletes numbered duplicate file created by SAF without writing content and records error', async () => {
    (FileSystem.StorageAccessFramework.readDirectoryAsync as jest.Mock).mockImplementation(async (uri: string) => {
      if (uri === 'content://vault/root') return ['content://vault/root/TreNote'];
      if (uri === 'content://vault/root/TreNote') return ['content://vault/root/TreNote/Health'];
      if (uri === 'content://vault/root/TreNote/Health') return ['content://vault/root/TreNote/Health/2026'];
      if (uri === 'content://vault/root/TreNote/Health/2026') return ['content://vault/root/TreNote/Health/2026/12'];
      return [];
    });
    (FileSystem.StorageAccessFramework.createFileAsync as jest.Mock).mockResolvedValueOnce(
      'content://vault/root/TreNote/Health/2026/12/2026-12-20_health%20(1).md'
    );

    const ok = await exportHealthDataToObsidian({ date: '2026-12-20' } as any);

    expect(ok).toBe(false);
    expect(FileSystem.StorageAccessFramework.writeAsStringAsync).not.toHaveBeenCalled();
    expect(FileSystem.deleteAsync).toHaveBeenCalledWith(
      'content://vault/root/TreNote/Health/2026/12/2026-12-20_health%20(1).md',
      { idempotent: true }
    );
    expect(mockSaveSetting).toHaveBeenCalledWith('obsidian_last_sync_status', 'error');
    expect(mockSaveSetting).toHaveBeenCalledWith(
      'obsidian_last_sync_error',
      expect.stringContaining('重複作成')
    );
  });

  it('does not fallback-copy to vault root when writing an already-found file fails', async () => {
    const todayStr = format(new Date(), 'yyyy-MM-dd');
    const [year, month] = todayStr.split('-');
    (getDB as jest.Mock).mockReturnValue({
      getAllAsync: jest.fn(async (sql: string) => {
        if (sql.includes('water_logs')) return [{ date: todayStr, timestamp: Date.now(), amount: 300, caffeine: 0 }];
        return [];
      }),
      getFirstAsync: jest.fn(async () => null),
    });

    (FileSystem.StorageAccessFramework.readDirectoryAsync as jest.Mock).mockImplementation(async (uri: string) => {
      if (uri === 'content://vault/root') return ['content://vault/root/TreNote'];
      if (uri === 'content://vault/root/TreNote') return ['content://vault/root/TreNote/Daily'];
      if (uri === 'content://vault/root/TreNote/Daily') return [`content://vault/root/TreNote/Daily/${year}`];
      if (uri === `content://vault/root/TreNote/Daily/${year}`) {
        return [`content://vault/root/TreNote/Daily/${year}/${month}`];
      }
      if (uri === `content://vault/root/TreNote/Daily/${year}/${month}`) {
        return [`content://vault/root/TreNote/Daily/${year}/${month}/TreNote_${todayStr}.md`];
      }
      return [];
    });
    (FileSystem.StorageAccessFramework.makeDirectoryAsync as jest.Mock).mockImplementation(
      async (parent: string, name: string) => `${parent}/${name}`
    );
    (FileSystem.StorageAccessFramework.createFileAsync as jest.Mock).mockImplementation(
      async (parent: string, name: string) => `${parent}/${name}`
    );
    (FileSystem.StorageAccessFramework.readAsStringAsync as jest.Mock).mockRejectedValue(
      new Error('EACCES: read failed')
    );

    const result = await syncLifelogToObsidianWithResult(true);

    expect(result.status).toBe('error');
    const createCalls = (FileSystem.StorageAccessFramework.createFileAsync as jest.Mock).mock.calls;
    const rootFallbackCalls = createCalls.filter((c) => c[0] === 'content://vault/root');
    expect(rootFallbackCalls).toHaveLength(0);
  });

  it('detects both legacy flat and YYYY/MM nested health notes in exportAllDataToObsidian', async () => {
    (getDB as jest.Mock).mockReturnValue({
      getAllAsync: jest.fn(async () => []),
      getFirstAsync: jest.fn(async () => null),
    });

    (FileSystem.StorageAccessFramework.readDirectoryAsync as jest.Mock).mockImplementation(async (uri: string) => {
      if (uri === 'content://vault/root') return ['content://vault/root/TreNote'];
      if (uri === 'content://vault/root/TreNote') {
        return ['content://vault/root/TreNote/Health', 'content://vault/root/TreNote/Daily'];
      }
      if (uri === 'content://vault/root/TreNote/Health') {
        return [
          'content://vault/root/TreNote/Health/2026-11-09_health.md',
          'content://vault/root/TreNote/Health/2026',
        ];
      }
      if (uri === 'content://vault/root/TreNote/Health/2026') {
        return ['content://vault/root/TreNote/Health/2026/12'];
      }
      if (uri === 'content://vault/root/TreNote/Health/2026/12') {
        return ['content://vault/root/TreNote/Health/2026/12/2026-12-20_health.md'];
      }
      return [];
    });
    (FileSystem.StorageAccessFramework.makeDirectoryAsync as jest.Mock).mockImplementation(
      async (parent: string, name: string) => `${parent}/${name}`
    );
    (FileSystem.StorageAccessFramework.createFileAsync as jest.Mock).mockImplementation(
      async (parent: string, name: string) => `${parent}/${name}`
    );
    (FileSystem.StorageAccessFramework.writeAsStringAsync as jest.Mock).mockResolvedValue(undefined);

    const res = await exportAllDataToObsidian();

    expect(res.failCount).toBe(0);
    expect(res.details.dailyCount).toBe(2);
    expect(FileSystem.StorageAccessFramework.createFileAsync).toHaveBeenCalledWith(
      'content://vault/root/TreNote/Daily/2026/11',
      'TreNote_2026-11-09.md',
      'text/markdown'
    );
    expect(FileSystem.StorageAccessFramework.createFileAsync).toHaveBeenCalledWith(
      'content://vault/root/TreNote/Daily/2026/12',
      'TreNote_2026-12-20.md',
      'text/markdown'
    );
    const readDirCalls = (FileSystem.StorageAccessFramework.readDirectoryAsync as jest.Mock).mock.calls.map(
      (c) => String(c[0])
    );
    expect(readDirCalls).not.toContain('content://vault/root/TreNote/Health/2026-11-09_health.md');
  });

  it('records error and does not write flat file when YYYY/MM subfolder creation fails', async () => {
    (FileSystem.StorageAccessFramework.readDirectoryAsync as jest.Mock).mockImplementation(async (uri: string) => {
      if (uri === 'content://vault/root') return ['content://vault/root/TreNote'];
      if (uri === 'content://vault/root/TreNote') return ['content://vault/root/TreNote/Health'];
      if (uri === 'content://vault/root/TreNote/Health') return [];
      return [];
    });
    (FileSystem.StorageAccessFramework.makeDirectoryAsync as jest.Mock).mockRejectedValueOnce(
      new Error('Permission denied creating year folder')
    );

    const ok = await exportHealthDataToObsidian({ date: '2026-12-20' } as any);

    expect(ok).toBe(false);
    expect(FileSystem.StorageAccessFramework.createFileAsync).not.toHaveBeenCalled();
    expect(FileSystem.StorageAccessFramework.writeAsStringAsync).not.toHaveBeenCalled();
    expect(mockSaveSetting).toHaveBeenCalledWith('obsidian_last_sync_status', 'error');
    expect(mockSaveSetting).toHaveBeenCalledWith(
      'obsidian_last_sync_error',
      expect.stringContaining('Permission denied creating year folder')
    );
  });
});
