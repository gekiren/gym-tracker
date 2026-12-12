import { Platform } from 'react-native';

const mockInsertRecords = jest.fn(async (_records: any[]) => [] as any[]);
const mockGetGrantedPermissions = jest.fn(async () => [
  { recordType: 'Weight', accessType: 'write' },
  { recordType: 'BodyFat', accessType: 'write' },
  { recordType: 'Height', accessType: 'write' },
  { recordType: 'LeanBodyMass', accessType: 'write' },
  { recordType: 'Hydration', accessType: 'write' },
  { recordType: 'ExerciseSession', accessType: 'write' },
  { recordType: 'ActiveCaloriesBurned', accessType: 'write' },
  { recordType: 'Nutrition', accessType: 'write' },
]);
const mockInitialize = jest.fn(async () => true);
const mockGetSdkStatus = jest.fn(async () => 3); // SDK_AVAILABLE

jest.mock('react-native-health-connect', () => ({
  SdkAvailabilityStatus: { SDK_AVAILABLE: 3 },
  initialize: () => mockInitialize(),
  getSdkStatus: () => mockGetSdkStatus(),
  getGrantedPermissions: () => mockGetGrantedPermissions(),
  insertRecords: (records: any[]) => mockInsertRecords(records),
  deleteRecordsByUuids: jest.fn(async () => undefined),
}));

let mockSettings: Record<string, string> = {};
const mockGetAllBodyLogs = jest.fn(async (_limit?: number | null) => [] as any[]);
const mockGetWaterLogsSince = jest.fn(async (_cutoffMs?: number | null) => [] as any[]);
const mockGetWorkoutsWithStats = jest.fn(async () => [] as any[]);
const mockLoadFullWorkoutData = jest.fn(async () => null);
const mockGetAllMealLogs = jest.fn(async () => [] as any[]);

jest.mock('../src/db/database', () => ({
  getSettings: jest.fn(async () => ({ ...mockSettings })),
  saveSetting: jest.fn(async (k: string, v: string) => {
    mockSettings[k] = v;
  }),
}));

jest.mock('../src/db/repositories/bodyRepository', () => ({
  getAllBodyLogs: (limit?: number | null) => mockGetAllBodyLogs(limit),
}));

jest.mock('../src/db/repositories/lifelogRepository', () => ({
  getWaterLogsSince: (cutoffMs?: number | null) => mockGetWaterLogsSince(cutoffMs),
}));

jest.mock('../src/db/repositories/workoutRepository', () => ({
  getWorkoutsWithStats: () => mockGetWorkoutsWithStats(),
  loadFullWorkoutData: () => mockLoadFullWorkoutData(),
}));

jest.mock('../src/db/repositories/nutritionRepository', () => ({
  getAllMealLogs: () => mockGetAllMealLogs(),
}));

import {
  pushRecentDataToHealthConnect,
  writeBodyLogsBatchToHealthConnect,
} from '../src/services/health/healthWriter';

function formatDaysAgoISO(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

describe('healthWriter - batch body write and flexible range', () => {
  const originalOS = Platform.OS;

  beforeEach(() => {
    jest.clearAllMocks();
    (Platform as any).OS = 'android';
    mockSettings = {
      health_auto_write_enabled: '1',
      health_write_body: '1',
    };
  });

  afterAll(() => {
    (Platform as any).OS = originalOS;
  });

  describe('writeBodyLogsBatchToHealthConnect', () => {
    it('autoWriteEnabled が OFF の場合は Health Connect へ書き込まない', async () => {
      mockSettings.health_auto_write_enabled = '0';

      const written = await writeBodyLogsBatchToHealthConnect([
        { date: '2026-12-10', weight: 70.5, source: 'ai_agent' },
      ]);

      expect(written).toBe(0);
      expect(mockInsertRecords).not.toHaveBeenCalled();
    });

    it('writeBody が OFF の場合は Health Connect へ書き込まない', async () => {
      mockSettings.health_write_body = '0';

      const written = await writeBodyLogsBatchToHealthConnect([
        { date: '2026-12-10', weight: 70.5, source: 'ai_agent' },
      ]);

      expect(written).toBe(0);
      expect(mockInsertRecords).not.toHaveBeenCalled();
    });

    it('health_connect 由来のログを除外し、ai_agent 由来の体組成を recordType ごとに書き込む', async () => {
      const written = await writeBodyLogsBatchToHealthConnect([
        {
          date: '2026-12-10',
          weight: 70.2,
          body_fat_rate: 15.0,
          lbm: 59.7,
          height: 175,
          source: 'ai_agent',
        },
        {
          date: '2026-12-11',
          weight: 70.0,
          source: 'health_connect',
        },
      ]);

      expect(written).toBe(4);
      expect(mockInsertRecords).toHaveBeenCalledTimes(4);
      const insertedTypes = (mockInsertRecords.mock.calls as any[][]).map(
        (call) => call[0]?.[0]?.recordType
      );
      expect(insertedTypes.sort()).toEqual([
        'BodyFat',
        'Height',
        'LeanBodyMass',
        'Weight',
      ]);
    });
  });

  describe('pushRecentDataToHealthConnect', () => {
    it('days=90 指定時は30日上限でクランプされず60日前の体組成と水分を書き込む', async () => {
      const sixtyDaysAgoISO = formatDaysAgoISO(60);
      const hundredDaysAgoISO = formatDaysAgoISO(100);
      const sixtyDaysAgoMs = Date.now() - 60 * 24 * 60 * 60 * 1000;

      mockGetAllBodyLogs.mockResolvedValueOnce([
        { date: sixtyDaysAgoISO, weight: 71.2, source: 'ai_agent' },
        { date: hundredDaysAgoISO, weight: 73.0, source: 'ai_agent' },
        { date: formatDaysAgoISO(2), weight: 69.8, source: 'health_connect' },
      ]);
      mockGetWaterLogsSince.mockResolvedValueOnce([
        { id: 1, amount: 300, timestamp: sixtyDaysAgoMs, date: sixtyDaysAgoISO },
      ]);

      const res = await pushRecentDataToHealthConnect(90);

      expect(mockGetAllBodyLogs).toHaveBeenCalledWith(180);
      expect(mockGetWaterLogsSince).toHaveBeenCalledWith(expect.any(Number));
      expect(res.body).toBe(1);
      expect(res.hydration).toBe(1);
      expect(res.errors).toEqual([]);
    });

    it('days=null (全期間) 指定時は LIMIT なしで過去すべての体組成・水分を対象にする', async () => {
      const oldDateISO = formatDaysAgoISO(250);
      const oldMs = Date.now() - 250 * 24 * 60 * 60 * 1000;

      mockGetAllBodyLogs.mockResolvedValueOnce([
        { date: oldDateISO, weight: 75.0, source: 'ai_agent' },
        { date: formatDaysAgoISO(1), weight: 69.5, source: 'manual' },
      ]);
      mockGetWaterLogsSince.mockResolvedValueOnce([
        { id: 10, amount: 250, timestamp: oldMs, date: oldDateISO },
      ]);

      const res = await pushRecentDataToHealthConnect(null);

      expect(mockGetAllBodyLogs).toHaveBeenCalledWith(null);
      expect(mockGetWaterLogsSince).toHaveBeenCalledWith(null);
      expect(res.body).toBe(2);
      expect(res.hydration).toBe(1);
      expect(res.errors).toEqual([]);
    });
  });
});
