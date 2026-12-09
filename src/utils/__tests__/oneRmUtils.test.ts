import {
  calculatePercentOf1RM,
  calculateSingleSet1RM,
  hasEnteredWeightForPercent,
  isPercent1RMEligibleExercise,
  normalizeStanceKey,
  resolveWeightFrom1RMPercent,
  roundToNearestStep,
} from '../oneRmUtils';
import { buildInitialSetsForExercise } from '../workoutSetBuilder';

describe('oneRmUtils', () => {
  it('normalizes stance and variation keys consistently', () => {
    expect(normalizeStanceKey(null, null)).toBe('default');
    expect(normalizeStanceKey('  ', '')).toBe('default');
    expect(normalizeStanceKey('ワイド', null)).toBe('ワイド');
    expect(normalizeStanceKey(null, 'ナロー')).toBe('ナロー');
    expect(normalizeStanceKey(' ハイバー ', 'ローバー')).toBe('ハイバー');
  });

  it('calculates integer-rounded 1RM with bodyweight addition when equipment is 自重', () => {
    // 100kg x 1 -> 100
    expect(calculateSingleSet1RM(100, 1, 'バーベル', 70)).toBe(100);
    // 80kg x 10 -> 80 * (1 + 10/30) = 106.666... -> 107
    expect(calculateSingleSet1RM(80, 10, 'バーベル', 70)).toBe(107);
    // Bodyweight 70kg + 20kg x 10 -> 90 * 1.3333 = 120
    expect(calculateSingleSet1RM(20, 10, '自重', 70)).toBe(120);
    // Bodyweight with null added weight uses bodyWeight only
    expect(calculateSingleSet1RM(null, 10, '自重', 70)).toBe(93);
    // Non-bodyweight with null or 0 weight returns null
    expect(calculateSingleSet1RM(null, 10, 'バーベル', 70)).toBeNull();
    expect(calculateSingleSet1RM(0, 10, 'バーベル', 70)).toBeNull();
  });

  it('calculates integer-rounded % of 1RM only when weight is entered', () => {
    expect(hasEnteredWeightForPercent(null, 'バーベル')).toBe(false);
    expect(hasEnteredWeightForPercent(0, 'バーベル')).toBe(false);
    expect(hasEnteredWeightForPercent(0, '自重')).toBe(true);

    expect(calculatePercentOf1RM(80, 107, 'バーベル', 70)).toBe(75); // 74.76 -> 75
    expect(calculatePercentOf1RM(null, 107, 'バーベル', 70)).toBeNull();
    expect(calculatePercentOf1RM(80, null, 'バーベル', 70)).toBeNull();

    // Bodyweight: +20kg + 70kg BW = 90kg vs 120kg 1RM = 75%
    expect(calculatePercentOf1RM(20, 120, '自重', 70)).toBe(75);
    // Pure bodyweight (+0kg): 70kg vs 120kg 1RM = 58%
    expect(calculatePercentOf1RM(0, 120, '自重', 70)).toBe(58);
  });

  it('converges weight to the nearest step (roundToNearestStep)', () => {
    expect(roundToNearestStep(80, 2.5)).toBe(80);
    expect(roundToNearestStep(81.0, 2.5)).toBe(80);
    expect(roundToNearestStep(81.3, 2.5)).toBe(82.5);
    expect(roundToNearestStep(81.25, 2.5)).toBe(82.5);
    expect(roundToNearestStep(63.4, 1.25)).toBe(63.75);
    expect(roundToNearestStep(62.8, 1.25)).toBe(62.5);
    expect(roundToNearestStep(24.3, 0.5)).toBe(24.5);
  });

  it('resolves weight from %1RM using stance 1RM, step, and bodyweight', () => {
    // 1RM 107 * 80% = 85.6 -> nearest 2.5 step is 85
    expect(resolveWeightFrom1RMPercent(80, 107, 2.5, 'バーベル', 70)).toBe(85);
    // 1RM 107 * 81% = 86.67 -> nearest 2.5 step is 87.5
    expect(resolveWeightFrom1RMPercent(81, 107, 2.5, 'バーベル', 70)).toBe(87.5);
    // No 1RM -> null
    expect(resolveWeightFrom1RMPercent(80, null, 2.5, 'バーベル', 70)).toBeNull();

    // Bodyweight: 1RM 120 * 75% = 90 total - 70 BW = +20kg
    expect(resolveWeightFrom1RMPercent(75, 120, 2.5, '自重', 70)).toBe(20);
    // Bodyweight clamped at 0 if target total < bodyWeight
    expect(resolveWeightFrom1RMPercent(50, 120, 2.5, '自重', 70)).toBe(0);
  });

  it('excludes cardio, treadmill, and plank from %1RM eligibility', () => {
    expect(isPercent1RMEligibleExercise('ベンチプレス', '胸')).toBe(true);
    expect(isPercent1RMEligibleExercise('プランク', '腹筋')).toBe(false);
    expect(isPercent1RMEligibleExercise('ランニング', '有酸素')).toBe(false);
    expect(isPercent1RMEligibleExercise('トレッドミル', '有酸素')).toBe(false);
  });
});

describe('workoutSetBuilder with %1RM routine', () => {
  it('resolves %1RM routine sets using stance-specific 1RM and weight_step without cross-stance fallback', () => {
    const sets = buildInitialSetsForExercise(
      {
        id: 1,
        name: 'ベンチプレス',
        equipment: 'バーベル',
        muscle_group: '胸',
        weight_step: 2.5,
        weight_mode: 'percent',
        max_1rm: 120,
        max_1rm_by_stance: {
          default: 100,
          ワイド: 120,
        },
        routineSets: [
          { set_number: 1, reps: 10, weight: null, weight_percent: 50, stance: null },
          { set_number: 2, reps: 5, weight: null, weight_percent: 82, stance: 'ワイド' },
          { set_number: 3, reps: 5, weight: null, weight_percent: 80, stance: 'ナロー' },
        ],
      },
      false,
      { warmupEnabled: true, globalThresholdPercent: 60, bodyWeight: 70 }
    );

    // Set 1: default stance 1RM 100 * 50% = 50 -> also <= 60% of max_1rm (120 * 60% = 72) -> auto warmup
    expect(sets[0].weight).toBe(50);
    expect(sets[0].is_warmup).toBe(true);

    // Set 2: ワイド stance 1RM 120 * 82% = 98.4 -> nearest 2.5 step = 97.5
    expect(sets[1].weight).toBe(97.5);
    expect(sets[1].is_warmup).toBe(false);

    // Set 3: ナロー has no 1RM record -> stays null (no fallback)
    expect(sets[2].weight).toBeNull();
  });
});
