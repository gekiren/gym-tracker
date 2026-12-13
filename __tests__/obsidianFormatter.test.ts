jest.mock('../src/db/database', () => ({
  getDB: jest.fn(),
  loadFullWorkoutData: jest.fn(),
}));

jest.mock('../src/i18n', () => ({
  __esModule: true,
  default: { t: (key: string) => key },
  translateExercise: (name: string) => name,
  translateStance: (stance: string) => stance,
}));

jest.mock('../src/services/obsidianService', () => ({}));

import {
  buildWorkoutObsidianNoteName,
  formatDailyLogToObsidianMarkdown,
  fetchDayLifelogData,
} from '../src/services/obsidian/obsidianFormatter';
import { getDB } from '../src/db/database';

describe('obsidianFormatter - buildWorkoutObsidianNoteName', () => {
  it('builds note name without extension by default', () => {
    const name = buildWorkoutObsidianNoteName({
      start_time: '2026-11-15T11:15:00',
      title: 'フリーワークアウト',
    });
    expect(name).toBe('2026-11-15_1115_フリーワークアウト');
  });

  it('builds file name with .md extension and sanitizes invalid characters', () => {
    const name = buildWorkoutObsidianNoteName(
      {
        start_time: '2026-11-15T06:05:00',
        title: '胸/肩:DAY*1',
      },
      true
    );
    expect(name).toBe('2026-11-15_0605_胸_肩_DAY_1.md');
  });

  it('falls back safely when start_time is invalid or missing', () => {
    const name = buildWorkoutObsidianNoteName(
      {
        start_time: 'invalid-date',
        title: 'テスト',
      },
      false,
      '2026-11-15'
    );
    expect(name).toBe('2026-11-15_テスト');
  });
});

describe('obsidianFormatter - formatDailyLogToObsidianMarkdown', () => {
  const sampleWorkouts = [
    {
      title: 'フリーワークアウト',
      start_time: '2026-11-15T11:15:00',
      exercises: [
        { exercise_name: 'デッドリフト', sets: [{}, {}, {}] },
      ],
    },
  ];

  it('embeds detailed workout notes by default and omits set count summary', () => {
    const md = formatDailyLogToObsidianMarkdown(
      '2026-11-15',
      sampleWorkouts,
      [],
      [],
      [],
      [
        {
          routineName: 'シャクティマット',
          timestamp: new Date('2026-11-15T00:12:00').getTime(),
          totalActualSeconds: 908,
          logs: [{ task_name: '背面', actual_seconds: 607 }],
        },
      ]
    );

    expect(md).toContain('### 🏋️ 本日のトレーニング (1件)');
    expect(md).toContain('![[2026-11-15_1115_フリーワークアウト]]');
    expect(md).not.toContain('デッドリフト: 3 sets');
    expect(md).toContain('### 🔄 達成ルーティン (1件)');
  });

  it('separates multiple embedded workouts cleanly', () => {
    const multiWorkouts = [
      { title: 'フリーワークアウト', start_time: '2026-11-14T15:30:00', exercises: [] },
      { title: 'フリーワークアウト', start_time: '2026-11-14T03:52:00', exercises: [] },
    ];
    const md = formatDailyLogToObsidianMarkdown('2026-11-14', multiWorkouts, [], [], []);
    expect(md).toContain('### 🏋️ 本日のトレーニング (2件)');
    expect(md).toContain('![[2026-11-14_1530_フリーワークアウト]]\n\n![[2026-11-14_0352_フリーワークアウト]]');
  });

  it('falls back to exercise set count summary when useWorkoutEmbeds is false', () => {
    const md = formatDailyLogToObsidianMarkdown(
      '2026-11-15',
      sampleWorkouts,
      [],
      [],
      [],
      undefined,
      undefined,
      { useWorkoutEmbeds: false }
    );

    expect(md).toContain('- **フリーワークアウト** (11:15)');
    expect(md).toContain('  - デッドリフト: 3 sets');
    expect(md).not.toContain('![[2026-11-15_1115_フリーワークアウト]]');
  });

  it('includes meal nutrition logs, body composition metrics, and health note embed when provided', () => {
    const md = formatDailyLogToObsidianMarkdown(
      '2026-11-19',
      [],
      [],
      [],
      [],
      undefined,
      {
        weight: 72.0,
        body_fat_rate: 15.2,
        lbm: 61.1,
        muscle_mass: 35.0,
        memo: '体調良好',
      },
      {
        mealLogs: [
          {
            meal_time: '08:00',
            meal_type: '朝食',
            name: 'プロテインとオートミール',
            calories: 420,
            protein: 32.5,
            fat: 6.2,
            carbs: 55.0,
            fiber: 5.5,
            sodium: 0.4,
          },
          {
            meal_time: '12:30',
            meal_type: '昼食',
            name: '鶏胸肉定食',
            calories: 650,
            protein: 45.0,
            fat: 12.0,
            carbs: 80.0,
            fiber: 4.0,
            sodium: 2.1,
          },
        ],
        includeHealthEmbed: true,
      }
    );

    expect(md).toContain('### 🍽️ 食事・栄養価 (2件)');
    expect(md).toContain('**合計**: 1070 kcal (P: 77.5g / F: 18.2g / C: 135.0g / 食物繊維: 9.5g / 塩分: 2.5g)');
    expect(md).toContain('08:00 [朝食] **プロテインとオートミール**: 420 kcal');
    expect(md).toContain('### ⚖️ 体組成');
    expect(md).toContain('- **体重**: 72.0 kg');
    expect(md).toContain('- **体脂肪率**: 15.2 %');
    expect(md).toContain('### 📊 ヘルスデータ');
    expect(md).toContain('![[2026-11-19_health]]');
    expect(md).toContain('### 📝 雑記・体調メモ\n\n体調良好');
  });

  it('includes height, circumferences (neck/waist/hip/wrist/ankle), and source in body section', () => {
    const md = formatDailyLogToObsidianMarkdown(
      '2026-12-13',
      [],
      [],
      [],
      [],
      undefined,
      {
        weight: 70.0,
        body_fat_rate: 15.0,
        lbm: 59.5,
        muscle_mass: 33.0,
        height: 175,
        neck: 38,
        waist: 80,
        hip: 92,
        wrist: 17,
        ankle: 22,
        source: 'navy_calc',
      }
    );

    expect(md).toContain('### ⚖️ 体組成');
    expect(md).toContain('- 📏 **身長**: 175 cm');
    expect(md).toContain('- 📐 **首回り**: 38 cm');
    expect(md).toContain('- 📐 **ウエスト**: 80 cm');
    expect(md).toContain('- 📐 **ヒップ**: 92 cm');
    expect(md).toContain('- 🦴 **手首最小囲**: 17 cm');
    expect(md).toContain('- 🦴 **足首最小囲**: 22 cm');
    expect(md).toContain('- 🏷️ **算出元**: navy_calc');
  });

  it('renders body section even when only circumference measurements are logged', () => {
    const md = formatDailyLogToObsidianMarkdown(
      '2026-12-13',
      [],
      [],
      [],
      [],
      undefined,
      {
        weight: null,
        body_fat_rate: null,
        lbm: null,
        muscle_mass: null,
        neck: 37.5,
        waist: 79.0,
        source: 'manual',
      }
    );

    expect(md).toContain('### ⚖️ 体組成');
    expect(md).toContain('- 📐 **首回り**: 37.5 cm');
    expect(md).toContain('- 📐 **ウエスト**: 79 cm');
    expect(md).toContain('- 🏷️ **算出元**: manual');
  });
});

describe('obsidianFormatter - fetchDayLifelogData exportBodyComposition flag', () => {
  const baseObsidianSettings: any = {
    exportWorkouts: false,
    exportExercises: false,
    exportWater: false,
    exportTime: false,
    exportHabits: false,
    exportRoutines: false,
    exportHealth: false,
    exportNutrition: false,
    exportBodyComposition: true,
  };

  it('skips body_composition_logs when exportBodyComposition is false', async () => {
    const getAllAsync = jest.fn().mockResolvedValue([{ date: '2026-12-10', weight: 70.5 }]);
    (getDB as jest.Mock).mockReturnValue({ getAllAsync, getFirstAsync: jest.fn() });

    const data = await fetchDayLifelogData('2026-12-10', {
      ...baseObsidianSettings,
      exportBodyComposition: false,
    });
    expect(data.bodyCompositionLog).toBeNull();
    expect(getAllAsync).not.toHaveBeenCalled();
  });

  it('includes body_composition_logs when exportBodyComposition is true', async () => {
    const getAllAsync = jest.fn().mockResolvedValue([{ date: '2026-12-10', weight: 70.5 }]);
    (getDB as jest.Mock).mockReturnValue({ getAllAsync, getFirstAsync: jest.fn() });

    const data = await fetchDayLifelogData('2026-12-10', {
      ...baseObsidianSettings,
      exportBodyComposition: true,
    });
    expect(data.bodyCompositionLog).toEqual({ date: '2026-12-10', weight: 70.5 });
  });
});
