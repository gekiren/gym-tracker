import { Platform } from 'react-native';
import * as driveApiClient from '../src/services/googleDrive/driveApiClient';
import {
  buildAgentGuideMarkdown,
  buildDriveExportBundle,
} from '../src/services/googleDrive/drivePayloadBuilder';
import {
  DEFAULT_GOOGLE_DRIVE_SYNC_SETTINGS,
  GoogleDriveSyncSettings,
} from '../src/services/googleDrive/types';
import {
  registerDriveSyncHandlers,
  triggerDebouncedDriveUpload,
} from '../src/services/googleDrive/driveSyncTrigger';
import {
  DRIVE_FILES,
  DRIVE_SYNC_SETTINGS_KEY,
  ensureFreshDriveUploadImpl,
  flushPendingDriveUploadImpl,
  initGoogleDriveSync,
  loadDriveSyncSettings,
  resetDriveSyncRuntimeStateForTests,
  scheduleDebouncedDriveUpload,
  uploadAppRecordsToDrive,
  checkDriveForProposals,
} from '../src/services/googleDriveSyncService';
import { updateBodyLog } from '../src/db/repositories/bodyRepository';
import { saveNutritionGoals } from '../src/db/repositories/nutritionRepository';
import { setCaffeineLimit, setWaterGoal } from '../src/db/repositories/lifelogRepository';
import { saveWorkout, deleteWorkout, updateWorkoutTitle } from '../src/db/repositories/workoutRepository';
import { useGoogleDriveSyncStore } from '../src/store/googleDriveSyncStore';

jest.mock('expo-document-picker', () => ({
  getDocumentAsync: jest.fn(),
}));

jest.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///mock-doc/',
  getInfoAsync: jest.fn(async () => ({ exists: false })),
  readAsStringAsync: jest.fn(async () => ''),
  writeAsStringAsync: jest.fn(async () => undefined),
  deleteAsync: jest.fn(async () => undefined),
}));

const mockSettings: Record<string, string> = {};
let mockWorkouts: any[] = [];
let mockWorkoutDetails: Record<number, any> = {};
let mockBodyLogs: any[] = [];
let mockWaterLogs: any[] = [];
let mockNutritionGoals: {
  calories: number;
  protein: number;
  fat: number;
  carbs: number;
  sodium: number;
  fiber: number;
  goal_type: 'cut' | 'maintain' | 'bulk';
} = {
  calories: 2200,
  protein: 150,
  fat: 60,
  carbs: 260,
  sodium: 7.5,
  fiber: 20,
  goal_type: 'cut',
};
let mockWaterGoal = 2000;
let mockCaffeineLimit = 400;

const mockConn = {
  runAsync: jest.fn(async () => ({ lastInsertRowId: 1, changes: 1 })),
  getFirstAsync: jest.fn(async () => null),
  getAllAsync: jest.fn(async () => []),
  withTransactionAsync: jest.fn(async (cb: () => Promise<void>) => {
    await cb();
  }),
};

jest.mock('../src/db/connection', () => ({
  getDB: jest.fn(() => mockConn),
  getDBPromise: jest.fn(async () => mockConn),
  withDBQueue: jest.fn(async (cb: (db: any) => Promise<any>) => cb(mockConn)),
}));

jest.mock('../src/db/exerciseDetailCache', () => ({
  invalidateExerciseDetailCache: jest.fn(),
}));

jest.mock('../src/db/dbBackupService', () => ({
  triggerDebouncedDataBackup: jest.fn(),
}));

jest.mock('../src/db/database', () => ({
  getDB: jest.fn(() => mockConn),
  initDB: jest.fn(async () => mockConn),
  getSettings: jest.fn(async () => ({ ...mockSettings })),
  saveSetting: jest.fn(async (key: string, value: string) => {
    mockSettings[key] = value;
  }),
  getSettingValue: jest.fn(async (key: string) => mockSettings[key] ?? null),
  getExercises: jest.fn(async () => []),
  addCustomExercise: jest.fn(async () => 99),
  getRoutines: jest.fn(async () => []),
  addRoutine: jest.fn(async () => undefined),
  updateRoutine: jest.fn(async () => undefined),
  deleteRoutine: jest.fn(async () => undefined),
  getMealPresets: jest.fn(async () => []),
  addMealPreset: jest.fn(async () => 1),
  updateMealPreset: jest.fn(async () => undefined),
  deleteMealPreset: jest.fn(async () => undefined),
  getWorkoutsWithStats: jest.fn(async () => mockWorkouts),
  loadFullWorkoutData: jest.fn(async (id: number) => mockWorkoutDetails[id] ?? null),
  getAllBodyLogs: jest.fn(async () => mockBodyLogs),
  getAllMealLogs: jest.fn(async () => []),
  getNutritionGoals: jest.fn(async () => ({ ...mockNutritionGoals })),
  getAllWaterLogs: jest.fn(async () => mockWaterLogs),
  getWaterGoal: jest.fn(async () => mockWaterGoal),
  getCaffeineLimit: jest.fn(async () => mockCaffeineLimit),
  getAllTimeLogs: jest.fn(async () => []),
  getHabitItems: jest.fn(async () => []),
  getAllHabitLogs: jest.fn(async () => []),
  getBodyLogByDate: jest.fn(async (date: string) => mockBodyLogs.find((b) => b.date === date) ?? null),
  upsertBodyLog: jest.fn(async (log: any) => {
    const idx = mockBodyLogs.findIndex((b) => b.date === log.date);
    if (idx >= 0) {
      mockBodyLogs[idx] = { ...mockBodyLogs[idx], ...log };
      return mockBodyLogs[idx].id;
    }
    const created = { id: mockBodyLogs.length + 1, ...log };
    mockBodyLogs.push(created);
    return created.id;
  }),
  withDBQueue: jest.fn(async (cb: (db: any) => Promise<any>) => cb(mockConn)),
}));

jest.mock('../src/services/health/healthWriter', () => ({
  writeBodyLogsBatchToHealthConnect: jest.fn(async () => 0),
}));

jest.mock('../src/store/lifelogStore', () => ({
  useLifelogStore: {
    getState: () => ({
      loadRoutineData: jest.fn(async () => undefined),
      loadTimeData: jest.fn(async () => undefined),
      loadHabitItems: jest.fn(async () => undefined),
      loadHabits: jest.fn(async () => undefined),
      resolveActiveDate: jest.fn(() => '2026-12-22'),
    }),
  },
}));

jest.mock('../src/store/settingsStore', () => {
  const state = {
    settings: { aiCompanionMemory: '初期メモリ' },
    setAiCompanionMemory: jest.fn(async (memory: string) => {
      state.settings.aiCompanionMemory = memory;
    }),
  };
  return {
    useSettingsStore: { getState: () => state },
  };
});

jest.mock('../src/store/bodyStore', () => ({
  useBodyStore: {
    getState: () => ({
      currentLog: null,
      loadBodyData: jest.fn(async () => undefined),
      loadAllHistory: jest.fn(async () => undefined),
    }),
  },
}));

function seedConnectedSettings(partial?: Partial<GoogleDriveSyncSettings>) {
  const merged: GoogleDriveSyncSettings = {
    ...DEFAULT_GOOGLE_DRIVE_SYNC_SETTINGS,
    enabled: true,
    autoUpload: true,
    autoDownload: true,
    applyMode: 'auto',
    includeMarkdownSummary: true,
    connectedEmail: 'trainer@example.com',
    folderId: 'folder_123',
    folderName: 'エージェント',
    folderPath: 'マイドライブ / トレノート / エージェント',
    ...partial,
  };
  mockSettings[DRIVE_SYNC_SETTINGS_KEY] = JSON.stringify(merged);
  mockSettings['google_drive_agent_guide_version'] = '2.3.106-snapshot-sync';
  useGoogleDriveSyncStore.getState().setSettings(merged);
  return merged;
}

describe('Google Drive snapshot sync consistency', () => {
  beforeEach(() => {
    Platform.OS = 'android';
    jest.useRealTimers();
    for (const k of Object.keys(mockSettings)) delete mockSettings[k];
    mockWorkouts = [
      {
        id: 1,
        title: '火 脚高強度',
        start_time: '2026-12-22T07:30:00+09:00',
        end_time: '2026-12-22T08:28:00+09:00',
        volume: 4200,
      },
    ];
    mockWorkoutDetails = {
      1: {
        id: 1,
        title: '火 脚高強度',
        start_time: '2026-12-22T07:30:00+09:00',
        end_time: '2026-12-22T08:28:00+09:00',
        notes: 'スクワット好調',
        calories: 320,
        exercises: [
          {
            exercise_id: 1,
            exercise_name: 'スクワット',
            notes: null,
            sets: [{ set_number: 1, weight: 100, reps: 5, rpe: 8, is_completed: true }],
          },
        ],
      },
    };
    mockBodyLogs = [{ id: 1, date: '2026-12-22', weight: 70.2, body_fat_rate: 14.5, muscle_mass: 33.4, lbm: 60.0 }];
    mockWaterLogs = [];
    mockNutritionGoals = {
      calories: 2200,
      protein: 150,
      fat: 60,
      carbs: 260,
      sodium: 7.5,
      fiber: 20,
      goal_type: 'cut',
    };
    mockWaterGoal = 2000;
    mockCaffeineLimit = 400;
    resetDriveSyncRuntimeStateForTests();
    registerDriveSyncHandlers({
      triggerDebounced: scheduleDebouncedDriveUpload,
      flushPending: flushPendingDriveUploadImpl,
      ensureFresh: ensureFreshDriveUploadImpl,
    });
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  afterEach(() => {
    resetDriveSyncRuntimeStateForTests();
    jest.useRealTimers();
  });

  test('要約とJSONは同一スナップショット情報（exportedAt/snapshotId/sourceRevision/period/latestWorkoutDate）を持つ', async () => {
    const bundle = await buildDriveExportBundle({
      now: new Date('2026-12-22T08:29:00+09:00'),
      sourceRevision: 7,
    });
    const parsedJson = JSON.parse(bundle.jsonContent);

    expect(parsedJson.exportedAt).toBe(bundle.exportedAt);
    expect(parsedJson.generatedAt).toBe(bundle.exportedAt);
    expect(parsedJson.snapshotId).toBe(bundle.snapshotId);
    expect(parsedJson.sourceRevision).toBe(7);
    expect(parsedJson.latestWorkoutDate).toBe('2026-12-22');
    expect(parsedJson.period.workoutsTo).toBe('2026-12-22');
    expect(parsedJson.period.lifelogTo).toBe('2026-12-22');

    expect(bundle.markdownSummary).toContain(`- 最終更新: ${bundle.exportedAt}`);
    expect(bundle.markdownSummary).toContain(`- スナップショットID: ${bundle.snapshotId} (rev: 7)`);
    expect(bundle.markdownSummary).toContain('- 最新ワークアウト日: 2026-12-22');
    expect(bundle.markdownSummary).toContain('火 脚高強度');

    const guide = buildAgentGuideMarkdown('マイドライブ / トレノート / エージェント');
    expect(guide).toContain('スナップショットID');
    expect(guide).toContain('snapshotId');
  });

  test('同一内容・同日なら再アップロードをスキップし、内容変更または日付変更でハッシュが変わる', async () => {
    seedConnectedSettings();
    jest.spyOn(driveApiClient, 'getDriveAccessToken').mockResolvedValue({
      accessToken: 'tok',
      email: 'trainer@example.com',
    });
    jest.spyOn(driveApiClient, 'ensureDriveFolder').mockResolvedValue('folder_123');
    jest.spyOn(driveApiClient, 'findFileInFolder').mockImplementation(async (_f, name) => ({
      id: `id_${name}`,
      name,
      mimeType: name.endsWith('.json') ? 'application/json' : 'text/markdown',
    }));
    const upsertSpy = jest
      .spyOn(driveApiClient, 'upsertTextFileInFolder')
      .mockImplementation(async (params) => ({
        id: params.existingFileId || `id_${params.fileName}`,
        name: params.fileName,
        mimeType: params.mimeType,
      }));

    const first = await uploadAppRecordsToDrive({ reason: 'workout_save' });
    expect(first.success).toBe(true);
    expect(upsertSpy).toHaveBeenCalledTimes(2);
    // 初回キャッシュ後は既存ファイルIDが維持されて渡されること

    upsertSpy.mockClear();
    const second = await uploadAppRecordsToDrive({ reason: 'noop_check' });
    expect(second.success).toBe(true);
    expect(second.skippedReason).toBe('unchanged');
    expect(upsertSpy).not.toHaveBeenCalled();

    // データ変更後はキャッシュ済みファイルIDを使って両ファイルが再アップロードされること
    mockBodyLogs = [{ id: 1, date: '2026-12-22', weight: 69.9, body_fat_rate: 14.2, muscle_mass: 33.4, lbm: 60.0 }];
    const third = await uploadAppRecordsToDrive({ reason: 'body_update' });
    expect(third.success).toBe(true);
    expect(upsertSpy).toHaveBeenCalledTimes(2);
    expect(upsertSpy).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        fileName: DRIVE_FILES.RECORDS_JSON,
        existingFileId: `id_${DRIVE_FILES.RECORDS_JSON}`,
      })
    );
    expect(upsertSpy).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        fileName: DRIVE_FILES.SUMMARY_MD,
        existingFileId: `id_${DRIVE_FILES.SUMMARY_MD}`,
      })
    );
  });

  test('片側アップロード失敗（JSON成功・MD失敗）時は次回回復で同一スナップショットのMDだけ追随する', async () => {
    seedConnectedSettings({
      guideMdFileId: `id_${DRIVE_FILES.GUIDE_MD}`,
      proposalsJsonFileId: `id_${DRIVE_FILES.PROPOSALS_JSON}`,
      recordsJsonFileId: `id_${DRIVE_FILES.RECORDS_JSON}`,
      summaryMdFileId: `id_${DRIVE_FILES.SUMMARY_MD}`,
    });
    jest.spyOn(driveApiClient, 'getDriveAccessToken').mockResolvedValue({
      accessToken: 'tok',
      email: 'trainer@example.com',
    });
    jest.spyOn(driveApiClient, 'ensureDriveFolder').mockResolvedValue('folder_123');
    jest.spyOn(driveApiClient, 'findFileInFolder').mockImplementation(async (_f, name) => ({
      id: `id_${name}`,
      name,
      mimeType: name.endsWith('.json') ? 'application/json' : 'text/markdown',
    }));

    const uploadedContents: Record<string, string> = {};
    let failSummaryOnce = true;
    const upsertSpy = jest
      .spyOn(driveApiClient, 'upsertTextFileInFolder')
      .mockImplementation(async (params) => {
        if (params.fileName === DRIVE_FILES.SUMMARY_MD && failSummaryOnce) {
          failSummaryOnce = false;
          throw new Error('Network timeout on summary upload');
        }
        uploadedContents[params.fileName] = params.content;
        return {
          id: params.existingFileId || `id_${params.fileName}`,
          name: params.fileName,
          mimeType: params.mimeType,
        };
      });

    const first = await uploadAppRecordsToDrive({ reason: 'workout_save' });
    expect(first.success).toBe(false);

    const savedAfterPartial = JSON.parse(mockSettings[DRIVE_SYNC_SETTINGS_KEY]) as GoogleDriveSyncSettings;
    expect(savedAfterPartial.pendingUpload).toBe(true);
    expect(savedAfterPartial.recordsJsonUploadedSnapshotId).toBe(savedAfterPartial.lastSnapshotId);
    expect(savedAfterPartial.summaryMdUploadedSnapshotId).toBeUndefined();

    const jsonParsed = JSON.parse(uploadedContents[DRIVE_FILES.RECORDS_JSON]);

    // 再試行時は MD のみアップロードされ、JSON と同一の snapshotId / exportedAt に収束すること
    upsertSpy.mockClear();
    await ensureFreshDriveUploadImpl('app_active', { bypassBackoff: true });

    expect(upsertSpy).toHaveBeenCalledTimes(1);
    expect(upsertSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        fileName: DRIVE_FILES.SUMMARY_MD,
        existingFileId: `id_${DRIVE_FILES.SUMMARY_MD}`,
      })
    );
    expect(uploadedContents[DRIVE_FILES.SUMMARY_MD]).toContain(
      `- 最終更新: ${jsonParsed.exportedAt}`
    );
    expect(uploadedContents[DRIVE_FILES.SUMMARY_MD]).toContain(
      `- スナップショットID: ${jsonParsed.snapshotId} (rev: ${jsonParsed.sourceRevision})`
    );

    const savedAfterRecovery = JSON.parse(mockSettings[DRIVE_SYNC_SETTINGS_KEY]) as GoogleDriveSyncSettings;
    expect(savedAfterRecovery.pendingUpload).toBe(false);
    expect(savedAfterRecovery.summaryMdUploadedSnapshotId).toBe(jsonParsed.snapshotId);
  });

  test('オフライン・プロセス再起動後も永続dirtyフラグにより起動時に両ファイルが回復アップロードされる', async () => {
    seedConnectedSettings({
      pendingUpload: true,
      pendingUploadReason: 'workout_save',
      sourceRevision: 3,
    });
    // メモリ状態を完全初期化して再起動を再現
    resetDriveSyncRuntimeStateForTests();

    jest.spyOn(driveApiClient, 'getDriveAccessToken').mockResolvedValue({
      accessToken: 'tok',
      email: 'trainer@example.com',
    });
    jest.spyOn(driveApiClient, 'ensureDriveFolder').mockResolvedValue('folder_123');
    jest.spyOn(driveApiClient, 'findFileInFolder').mockImplementation(async (_f, name) => ({
      id: `id_${name}`,
      name,
      mimeType: 'text/plain',
    }));
    const upsertSpy = jest
      .spyOn(driveApiClient, 'upsertTextFileInFolder')
      .mockImplementation(async (params) => ({
        id: params.existingFileId || `id_${params.fileName}`,
        name: params.fileName,
        mimeType: params.mimeType,
      }));

    await initGoogleDriveSync();
    // launch catch-up promise settles
    await new Promise((r) => setTimeout(r, 20));

    expect(upsertSpy).toHaveBeenCalledWith(
      expect.objectContaining({ fileName: DRIVE_FILES.RECORDS_JSON })
    );
    expect(upsertSpy).toHaveBeenCalledWith(
      expect.objectContaining({ fileName: DRIVE_FILES.SUMMARY_MD })
    );
    const saved = JSON.parse(mockSettings[DRIVE_SYNC_SETTINGS_KEY]) as GoogleDriveSyncSettings;
    expect(saved.pendingUpload).toBe(false);
  });

  test('日付が変わった後の復帰時に相対期間を再計算して再アップロードする', async () => {
    seedConnectedSettings({
      lastGeneratedDate: '2026-12-21',
      lastSnapshotId: 'snap_2026-12-21_oldhash12345',
      lastContentHash: 'oldhash123456789',
      recordsJsonFileId: 'id_json',
      summaryMdFileId: 'id_md',
      recordsJsonUploadedSnapshotId: 'snap_2026-12-21_oldhash12345',
      summaryMdUploadedSnapshotId: 'snap_2026-12-21_oldhash12345',
      guideMdFileId: 'id_guide',
      proposalsJsonFileId: 'id_prop',
      pendingUpload: false,
    });
    jest.spyOn(driveApiClient, 'getDriveAccessToken').mockResolvedValue({
      accessToken: 'tok',
      email: 'trainer@example.com',
    });
    jest.spyOn(driveApiClient, 'ensureDriveFolder').mockResolvedValue('folder_123');
    const upsertSpy = jest
      .spyOn(driveApiClient, 'upsertTextFileInFolder')
      .mockImplementation(async (params) => ({
        id: params.existingFileId || `id_${params.fileName}`,
        name: params.fileName,
        mimeType: params.mimeType,
      }));

    await ensureFreshDriveUploadImpl('app_active', { bypassBackoff: true });

    expect(upsertSpy).toHaveBeenCalledTimes(2);
    const saved = JSON.parse(mockSettings[DRIVE_SYNC_SETTINGS_KEY]) as GoogleDriveSyncSettings;
    expect(saved.lastGeneratedDate).not.toBe('2026-12-21');
  });

  test('アップロード中に届いた新しい変更は破棄されず追従アップロードされる', async () => {
    seedConnectedSettings({
      guideMdFileId: 'id_guide',
      proposalsJsonFileId: 'id_prop',
      recordsJsonFileId: 'id_json',
      summaryMdFileId: 'id_md',
    });
    jest.spyOn(driveApiClient, 'getDriveAccessToken').mockResolvedValue({
      accessToken: 'tok',
      email: 'trainer@example.com',
    });
    jest.spyOn(driveApiClient, 'ensureDriveFolder').mockResolvedValue('folder_123');

    const jsonUploads: any[] = [];
    let firstUploadPaused = true;
    jest.spyOn(driveApiClient, 'upsertTextFileInFolder').mockImplementation(async (params) => {
      if (params.fileName === DRIVE_FILES.RECORDS_JSON) {
        jsonUploads.push(JSON.parse(params.content));
        if (firstUploadPaused) {
          firstUploadPaused = false;
          // 1回目のアップロード中に体組成データが更新されたケースを再現
          mockBodyLogs = [{ id: 1, date: '2026-12-22', weight: 69.5, body_fat_rate: 14.0, muscle_mass: 33.4, lbm: 60.0 }];
          void uploadAppRecordsToDrive({ reason: 'body_update_during_flight' });
        }
      }
      return {
        id: params.existingFileId || `id_${params.fileName}`,
        name: params.fileName,
        mimeType: params.mimeType,
      };
    });

    await uploadAppRecordsToDrive({ reason: 'initial_change', waitForInFlight: true });

    expect(jsonUploads.length).toBeGreaterThanOrEqual(2);
    expect(jsonUploads[0].bodyComposition.latest.weight).toBe(70.2);
    expect(jsonUploads[jsonUploads.length - 1].bodyComposition.latest.weight).toBe(69.5);
  });

  test('ai_agent_proposals.json の適用後は要約・JSONを更新してから status: applied を書き戻す', async () => {
    seedConnectedSettings({
      guideMdFileId: 'id_guide',
      proposalsJsonFileId: 'id_prop',
      recordsJsonFileId: 'id_json',
      summaryMdFileId: 'id_md',
    });
    jest.spyOn(driveApiClient, 'getDriveAccessToken').mockResolvedValue({
      accessToken: 'tok',
      email: 'trainer@example.com',
    });
    jest.spyOn(driveApiClient, 'ensureDriveFolder').mockResolvedValue('folder_123');
    jest.spyOn(driveApiClient, 'findFileInFolder').mockResolvedValue({
      id: 'id_prop',
      name: DRIVE_FILES.PROPOSALS_JSON,
      mimeType: 'application/json',
    });
    jest.spyOn(driveApiClient, 'downloadTextFileById').mockResolvedValue(
      JSON.stringify({
        schemaVersion: 1,
        proposalId: 'prop_20261222_body',
        updatedAt: '2026-12-22T09:00:00+09:00',
        status: 'pending',
        bodyComposition: [{ date: '2026-12-22', action: 'upsert', weight: 69.8 }],
      })
    );

    const callOrder: string[] = [];
    jest.spyOn(driveApiClient, 'upsertTextFileInFolder').mockImplementation(async (params) => {
      callOrder.push(params.fileName);
      if (params.fileName === DRIVE_FILES.RECORDS_JSON) {
        const parsed = JSON.parse(params.content);
        expect(parsed.bodyComposition.latest.weight).toBe(69.8);
      }
      if (params.fileName === DRIVE_FILES.SUMMARY_MD) {
        expect(params.content).toContain('69.8 kg');
      }
      if (params.fileName === DRIVE_FILES.PROPOSALS_JSON) {
        const parsed = JSON.parse(params.content);
        expect(parsed.status).toBe('applied');
      }
      return {
        id: params.existingFileId || `id_${params.fileName}`,
        name: params.fileName,
        mimeType: params.mimeType,
      };
    });

    const res = await checkDriveForProposals({ interactive: false, force: true, reason: 'manual_test' });
    expect(res.status).toBe('applied');
    expect(callOrder).toEqual([
      DRIVE_FILES.RECORDS_JSON,
      DRIVE_FILES.SUMMARY_MD,
      DRIVE_FILES.PROPOSALS_JSON,
    ]);
  });

  test('短時間の連続変更はデバウンスでまとまり、maxWait（30秒）で打ち切られる', async () => {
    jest.useFakeTimers();
    seedConnectedSettings({
      guideMdFileId: 'id_guide',
      proposalsJsonFileId: 'id_prop',
      recordsJsonFileId: 'id_json',
      summaryMdFileId: 'id_md',
    });
    await loadDriveSyncSettings();
    jest.spyOn(driveApiClient, 'getDriveAccessToken').mockResolvedValue({
      accessToken: 'tok',
      email: 'trainer@example.com',
    });
    jest.spyOn(driveApiClient, 'ensureDriveFolder').mockResolvedValue('folder_123');
    const upsertSpy = jest
      .spyOn(driveApiClient, 'upsertTextFileInFolder')
      .mockImplementation(async (params) => ({
        id: params.existingFileId || `id_${params.fileName}`,
        name: params.fileName,
        mimeType: params.mimeType,
      }));

    // 7秒間隔で連続変更しても 30秒経過で必ず発火する
    scheduleDebouncedDriveUpload('edit_1', 8000);
    await jest.advanceTimersByTimeAsync(7000);
    scheduleDebouncedDriveUpload('edit_2', 8000);
    await jest.advanceTimersByTimeAsync(7000);
    scheduleDebouncedDriveUpload('edit_3', 8000);
    await jest.advanceTimersByTimeAsync(7000);
    scheduleDebouncedDriveUpload('edit_4', 8000);
    await jest.advanceTimersByTimeAsync(7000);
    expect(upsertSpy).not.toHaveBeenCalled();

    scheduleDebouncedDriveUpload('edit_5', 8000);
    await jest.advanceTimersByTimeAsync(2500);
    expect(upsertSpy).toHaveBeenCalledTimes(2); // JSON + MD の1組のみ
  });

  test('修正した各種データ変更経路が Drive アップロードトリガーを発火する', async () => {
    const triggerSpy = jest.fn();
    registerDriveSyncHandlers({
      triggerDebounced: triggerSpy,
      flushPending: async () => undefined,
      ensureFresh: async () => undefined,
    });

    await updateBodyLog({
      id: 1,
      date: '2026-12-22',
      weight: 70.0,
      body_fat_rate: 14.5,
      muscle_mass: 33.4,
      lbm: 60.0,
      height: 175,
      neck: null,
      waist: null,
      hip: null,
      wrist: null,
      ankle: null,
      gender: 'male',
      source: 'manual',
      memo: null,
      created_at: Date.now(),
    });
    await saveNutritionGoals(mockNutritionGoals);
    await setWaterGoal(2500);
    await setCaffeineLimit(350);
    await saveWorkout('火 脚高強度', '2026-12-22T07:30:00+09:00', '2026-12-22T08:28:00+09:00', null, []);
    await updateWorkoutTitle(1, '火 脚高強度（更新）');
    await deleteWorkout(1);

    const reasons = triggerSpy.mock.calls.map((c) => c[0]);
    expect(reasons).toContain('body_update');
    expect(reasons).toContain('nutrition_goals_update');
    expect(reasons).toContain('water_goal_update');
    expect(reasons).toContain('caffeine_limit_update');
    expect(reasons).toContain('workout_save');
    expect(reasons).toContain('workout_title_update');
    expect(reasons).toContain('workout_delete');

    // 直接トリガー関数も経由できること
    triggerDebouncedDriveUpload('health_connect_hydration_import', 8000);
    expect(triggerSpy).toHaveBeenCalledWith('health_connect_hydration_import', 8000);
  });

  test('upsertTextFileInFolder はキャッシュ済みIDへPATCHし、404時のみ再検索して回復する', async () => {
    const accountSyncService = require('../src/services/accountSyncService');
    const signInSpy = jest
      .spyOn(accountSyncService, 'getGoogleSigninModule')
      .mockReturnValue({
        GoogleSignin: {
          configure: jest.fn(),
          getCurrentUser: jest.fn(() => ({
            user: { email: 'trainer@example.com' },
            scopes: ['email', 'profile', driveApiClient.GOOGLE_DRIVE_SCOPE],
          })),
          signInSilently: jest.fn(),
          getTokens: jest.fn(async () => ({ accessToken: 'tok' })),
          clearCachedAccessToken: jest.fn(async () => undefined),
        },
      });

    const fetchMock = jest.fn(async (url: string, init?: any) => {
      if (init?.method === 'PATCH' && url.includes('deleted_id')) {
        return { ok: false, status: 404, text: async () => 'Not Found' } as Response;
      }
      if (init?.method === 'GET' && url.includes('files?q=')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            files: [{ id: 'recovered_id', name: DRIVE_FILES.SUMMARY_MD, mimeType: 'text/markdown' }],
          }),
        } as Response;
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          id: url.includes('existing_id') ? 'existing_id' : 'recovered_id',
          name: DRIVE_FILES.SUMMARY_MD,
          mimeType: 'text/markdown',
        }),
      } as Response;
    });
    const origFetch = global.fetch;
    global.fetch = fetchMock as any;

    try {
      const res1 = await driveApiClient.upsertTextFileInFolder({
        folderId: 'folder_123',
        fileName: DRIVE_FILES.SUMMARY_MD,
        content: '# ok',
        mimeType: 'text/markdown',
        existingFileId: 'existing_id',
      });
      expect(res1.id).toBe('existing_id');
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(fetchMock.mock.calls[0][1].method).toBe('PATCH');

      fetchMock.mockClear();
      const res2 = await driveApiClient.upsertTextFileInFolder({
        folderId: 'folder_123',
        fileName: DRIVE_FILES.SUMMARY_MD,
        content: '# ok2',
        mimeType: 'text/markdown',
        existingFileId: 'deleted_id',
      });
      expect(res2.id).toBe('recovered_id');
      expect(fetchMock.mock.calls[0][1].method).toBe('PATCH');
      expect(fetchMock.mock.calls[1][1].method).toBe('GET');
      expect(fetchMock.mock.calls[2][1].method).toBe('PATCH');
    } finally {
      global.fetch = origFetch;
      signInSpy.mockRestore();
    }
  });

  test('提案適用後のDriveアップロード失敗時は pendingUpload を維持し status: applied の先行書き戻しを保留する', async () => {
    seedConnectedSettings({
      guideMdFileId: 'id_guide',
      proposalsJsonFileId: 'id_prop',
      recordsJsonFileId: 'id_json',
      summaryMdFileId: 'id_md',
    });
    jest.spyOn(driveApiClient, 'getDriveAccessToken').mockResolvedValue({
      accessToken: 'tok',
      email: 'trainer@example.com',
    });
    jest.spyOn(driveApiClient, 'ensureDriveFolder').mockResolvedValue('folder_123');
    jest.spyOn(driveApiClient, 'findFileInFolder').mockResolvedValue({
      id: 'id_prop',
      name: DRIVE_FILES.PROPOSALS_JSON,
      mimeType: 'application/json',
    });
    jest.spyOn(driveApiClient, 'downloadTextFileById').mockResolvedValue(
      JSON.stringify({
        schemaVersion: 1,
        proposalId: 'prop_20261222_fail',
        updatedAt: '2026-12-22T09:10:00+09:00',
        status: 'pending',
        bodyComposition: [{ date: '2026-12-22', action: 'upsert', weight: 69.7 }],
      })
    );
    const upsertSpy = jest
      .spyOn(driveApiClient, 'upsertTextFileInFolder')
      .mockImplementation(async (params) => {
        if (params.fileName === DRIVE_FILES.SUMMARY_MD) {
          throw new Error('temporary network error');
        }
        return {
          id: params.existingFileId || `id_${params.fileName}`,
          name: params.fileName,
          mimeType: params.mimeType,
        };
      });

    const res = await checkDriveForProposals({ interactive: false, force: true, reason: 'manual_test' });
    expect(res.status).toBe('applied');
    expect(upsertSpy.mock.calls.some((c) => c[0].fileName === DRIVE_FILES.PROPOSALS_JSON)).toBe(false);
    const saved = JSON.parse(mockSettings[DRIVE_SYNC_SETTINGS_KEY]) as GoogleDriveSyncSettings;
    expect(saved.pendingUpload).toBe(true);
    expect(saved.lastAppliedProposalId).toBe('prop_20261222_fail');
  });
});
