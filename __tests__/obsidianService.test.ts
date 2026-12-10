jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
}));

jest.mock('expo-file-system/legacy', () => ({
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
import {
  parseScheduleTime,
  shouldRunScheduledObsidianSync,
  requestVaultDirectoryPermission,
  syncLifelogToObsidian,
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
});
