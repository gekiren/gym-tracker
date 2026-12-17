import {
  computeRoutineComparison,
  formatDurationSecondsCompact,
  formatRoutineSetsCompact,
  formatSignedDurationSecondsDelta,
  formatSignedVolumeDelta,
  PreviousRoutineWorkout,
} from '../routineComparison';

const makePrevWorkout = (): PreviousRoutineWorkout => ({
  workoutId: 101,
  title: 'Push Day',
  startTime: '2026-12-10T10:00:00.000Z',
  endTime: '2026-12-10T10:45:00.000Z',
  durationMinutes: 45,
  notes: 'フォーム意識',
  matchedBy: 'routine_id',
  exercises: [
    {
      workoutExerciseId: 1,
      exerciseId: 10,
      exerciseName: 'ベンチプレス',
      equipment: 'バーベル',
      muscleGroup: '胸',
      notes: 'ボトムで止めない',
      sets: [
        {
          setNumber: 1,
          weight: 60,
          reps: 10,
          rpe: 8,
          speed: null,
          incline: null,
          workSeconds: null,
          stance: null,
          variation: null,
          side: null,
        },
        {
          setNumber: 2,
          weight: 60,
          reps: 10,
          rpe: 8.5,
          speed: null,
          incline: null,
          workSeconds: null,
          stance: null,
          variation: null,
          side: null,
        },
      ],
    },
    {
      workoutExerciseId: 2,
      exerciseId: 20,
      exerciseName: 'ショルダープレス',
      equipment: 'ダンベル',
      muscleGroup: '肩',
      notes: null,
      sets: [
        {
          setNumber: 1,
          weight: 20,
          reps: 10,
          rpe: null,
          speed: null,
          incline: null,
          workSeconds: null,
          stance: null,
          variation: null,
          side: null,
        },
      ],
    },
  ],
});

describe('routineComparison', () => {
  it('returns null when previousWorkout is null', () => {
    const res = computeRoutineComparison([], null);
    expect(res).toBeNull();
  });

  it('computes live matched-exercise delta mid-workout before remaining exercises are completed', () => {
    const prev = makePrevWorkout(); // Bench: 1200, Shoulder: 200 -> Total 1400
    const res = computeRoutineComparison(
      [
        {
          id: 'ex-1',
          exercise_id: 10,
          name: 'ベンチプレス',
          equipment: 'バーベル',
          muscle_group: '胸',
          sets: [
            { set_number: 1, weight: 65, reps: 10, is_completed: true },
            { set_number: 2, weight: 65, reps: 10, is_completed: true },
          ],
        },
        {
          id: 'ex-2',
          exercise_id: 20,
          name: 'ショルダープレス',
          equipment: 'ダンベル',
          muscle_group: '肩',
          sets: [{ set_number: 1, weight: 20, reps: 10, is_completed: false }],
        },
      ],
      prev
    );

    expect(res).not.toBeNull();
    // Overall progress: 1300 / 1400
    expect(res!.currentCompletedVolume).toBe(1300);
    expect(res!.previousTotalVolume).toBe(1400);
    expect(res!.volumeDelta).toBe(-100);
    expect(res!.volumeProgressPercent).toBe(93);

    // Matched completed (only Bench is completed so far): 1300 vs 1200 -> +100 (+8.3%)
    expect(res!.matchedCompletedVolumeCurrent).toBe(1300);
    expect(res!.matchedCompletedVolumePrevious).toBe(1200);
    expect(res!.matchedVolumeDelta).toBe(100);
    expect(res!.matchedVolumeDeltaPercent).toBe(8.3);

    expect(res!.currentCompletedSets).toBe(2);
    expect(res!.currentPlannedSets).toBe(3);
    expect(res!.previousTotalSets).toBe(3);

    const benchComp = res!.exerciseComparisons[0];
    expect(benchComp.status).toBe('matched');
    expect(benchComp.volumeDelta).toBe(100);
    expect(benchComp.effective1RmDelta).toBeGreaterThan(0);
    expect(benchComp.currentBestSet).toEqual({ weight: 65, reps: 10 });

    const shoulderComp = res!.exerciseComparisons[1];
    expect(shoulderComp.hasCurrentCompleted).toBe(false);
    expect(shoulderComp.volumeDelta).toBeNull();
  });

  it('excludes warmup sets when warmupEnabled is true and adds bodyWeight for bodyweight exercises', () => {
    const prev: PreviousRoutineWorkout = {
      workoutId: 202,
      title: 'Bodyweight Routine',
      startTime: '2026-12-11T09:00:00.000Z',
      endTime: '2026-12-11T09:30:00.000Z',
      durationMinutes: 30,
      notes: null,
      matchedBy: 'title',
      exercises: [
        {
          workoutExerciseId: 10,
          exerciseId: 30,
          exerciseName: '懸垂',
          equipment: '自重',
          muscleGroup: '背中',
          notes: null,
          sets: [
            {
              setNumber: 1,
              weight: 10,
              reps: 8,
              rpe: null,
              speed: null,
              incline: null,
              workSeconds: null,
              stance: null,
              variation: null,
              side: null,
            },
          ],
        },
      ],
    };

    const res = computeRoutineComparison(
      [
        {
          id: 'ex-bw',
          exercise_id: 30,
          name: '懸垂',
          equipment: '自重',
          muscle_group: '背中',
          sets: [
            { set_number: 1, weight: 0, reps: 5, is_completed: true, is_warmup: true },
            { set_number: 2, weight: 10, reps: 10, is_completed: true, is_warmup: false },
          ],
        },
      ],
      prev,
      { bodyWeight: 70, warmupEnabled: true, currentDurationMinutes: 27 }
    );

    // Previous: (10 + 70) * 8 = 640
    // Current (warmup excluded): (10 + 70) * 10 = 800
    expect(res!.previousTotalVolume).toBe(640);
    expect(res!.currentCompletedVolume).toBe(800);
    expect(res!.matchedVolumeDelta).toBe(160);
    expect(res!.durationDeltaMinutes).toBe(-3);
  });

  it('tracks aerobic/treadmill duration deltas and exercises added/removed since last routine', () => {
    const prev: PreviousRoutineWorkout = {
      workoutId: 303,
      title: 'Cardio & Core',
      startTime: '2026-12-12T08:00:00.000Z',
      endTime: null,
      durationMinutes: null,
      notes: null,
      matchedBy: 'routine_id',
      exercises: [
        {
          workoutExerciseId: 21,
          exerciseId: 40,
          exerciseName: 'トレッドミル',
          equipment: 'マシン',
          muscleGroup: '有酸素',
          notes: null,
          sets: [
            {
              setNumber: 1,
              weight: null,
              reps: null,
              rpe: null,
              speed: 8.5,
              incline: 2,
              workSeconds: 1200,
              stance: null,
              variation: null,
              side: null,
            },
          ],
        },
        {
          workoutExerciseId: 22,
          exerciseId: 50,
          exerciseName: 'クランチ',
          equipment: '自重',
          muscleGroup: '腹筋',
          notes: null,
          sets: [
            {
              setNumber: 1,
              weight: 0,
              reps: 20,
              rpe: null,
              speed: null,
              incline: null,
              workSeconds: null,
              stance: null,
              variation: null,
              side: null,
            },
          ],
        },
      ],
    };

    const res = computeRoutineComparison(
      [
        {
          id: 'cur-1',
          exercise_id: 40,
          name: 'トレッドミル',
          equipment: 'マシン',
          muscle_group: '有酸素',
          sets: [{ set_number: 1, weight: null, reps: null, speed: 9.0, work_seconds: 1500, is_completed: true }],
        },
        {
          id: 'cur-2',
          exercise_id: 60,
          name: 'レッグレイズ',
          equipment: '自重',
          muscle_group: '腹筋',
          sets: [{ set_number: 1, weight: 0, reps: 15, is_completed: true }],
        },
      ],
      prev
    );

    expect(res!.exerciseComparisons).toHaveLength(3);
    expect(res!.exerciseComparisons[0].status).toBe('matched');
    expect(res!.exerciseComparisons[0].isAerobicOrTreadmill).toBe(true);
    expect(res!.exerciseComparisons[0].workSecondsDelta).toBe(300);

    expect(res!.exerciseComparisons[1].status).toBe('new_in_current');
    expect(res!.exerciseComparisons[2].status).toBe('only_in_previous');
    expect(res!.exerciseComparisons[2].exerciseName).toBe('クランチ');
  });

  it('formats signed volume, duration, and compact sets cleanly', () => {
    expect(formatSignedVolumeDelta(150, 'kg')).toBe('+150 kg');
    expect(formatSignedVolumeDelta(-42.5, 'kg')).toBe('-42.5 kg');
    expect(formatSignedVolumeDelta(0, 'lbs')).toBe('±0 lbs');

    expect(formatDurationSecondsCompact(90)).toBe('1:30');
    expect(formatDurationSecondsCompact(45)).toBe('45s');
    expect(formatSignedDurationSecondsDelta(120)).toBe('+2:00');
    expect(formatSignedDurationSecondsDelta(-30)).toBe('-30s');

    expect(
      formatRoutineSetsCompact(
        [
          { weight: 60, reps: 10 },
          { weight: 60, reps: 9 },
        ],
        false
      )
    ).toBe('60×10, 60×9');

    expect(
      formatRoutineSetsCompact([{ weight: null, reps: null, speed: 8.5, workSeconds: 600 }], true)
    ).toBe('8.5km/h·10:00');
  });
});
