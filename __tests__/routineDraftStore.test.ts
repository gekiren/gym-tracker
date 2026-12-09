import { useRoutineDraftStore } from '../src/store/routineDraftStore';

describe('useRoutineDraftStore', () => {
  beforeEach(() => {
    useRoutineDraftStore.getState().clearDraft();
  });

  it('assigns unique uid and preserves weight_step on addDraftExercise and setDraftRoutine', () => {
    const store = useRoutineDraftStore.getState();
    store.addDraftExercise({
      id: 1,
      name: 'ベンチプレス',
      weight_step: 2.5,
      muscle_group: '胸',
    });
    store.addDraftExercise({
      id: 1,
      name: 'ベンチプレス',
      weight_step: 1.0,
      muscle_group: '胸',
    });

    const added = useRoutineDraftStore.getState().draftRoutine.exercises;
    expect(added).toHaveLength(2);
    expect(added[0].uid).toBeTruthy();
    expect(added[1].uid).toBeTruthy();
    expect(added[0].uid).not.toBe(added[1].uid);
    expect(added[0].weight_step).toBe(2.5);
    expect(added[1].weight_step).toBe(1.0);

    useRoutineDraftStore.getState().setDraftRoutine('Push Day', [
      { id: 10, name: 'ベンチプレス', weight_step: 2.5, sets: [] },
      { id: 20, name: 'スクワット', weight_step: 5.0, sets: [] },
    ]);
    const loaded = useRoutineDraftStore.getState().draftRoutine.exercises;
    expect(loaded[0].uid).toBeTruthy();
    expect(loaded[1].uid).toBeTruthy();
    expect(loaded[0].uid).not.toBe(loaded[1].uid);
    expect(loaded[1].weight_step).toBe(5.0);
  });

  it('moves exercises between valid indices and preserves their sets and uids', () => {
    useRoutineDraftStore.getState().setDraftRoutine('Upper', [
      {
        id: 1,
        name: 'ベンチプレス',
        sets: [{ id: 's1', set_number: 1, weight: 80, reps: 8, rpe: 8 }],
      },
      {
        id: 2,
        name: 'ラットプルダウン',
        sets: [{ id: 's2', set_number: 1, weight: 55, reps: 10, rpe: 8 }],
      },
      {
        id: 3,
        name: 'サイドレイズ',
        sets: [{ id: 's3', set_number: 1, weight: 10, reps: 15, rpe: 9 }],
      },
    ]);

    const initialUids = useRoutineDraftStore.getState().draftRoutine.exercises.map((e) => e.uid);

    // Move first item down to index 1
    useRoutineDraftStore.getState().moveDraftExercise(0, 1);
    let exercises = useRoutineDraftStore.getState().draftRoutine.exercises;
    expect(exercises.map((e) => e.id)).toEqual([2, 1, 3]);
    expect(exercises.map((e) => e.uid)).toEqual([initialUids[1], initialUids[0], initialUids[2]]);
    expect(exercises[1].sets[0].weight).toBe(80);

    // Move last item up to index 1
    useRoutineDraftStore.getState().moveDraftExercise(2, 1);
    exercises = useRoutineDraftStore.getState().draftRoutine.exercises;
    expect(exercises.map((e) => e.id)).toEqual([2, 3, 1]);
  });

  it('ignores out-of-bounds and no-op moveDraftExercise calls', () => {
    useRoutineDraftStore.getState().setDraftRoutine('Test', [
      { id: 1, name: 'A', sets: [] },
      { id: 2, name: 'B', sets: [] },
    ]);

    const before = useRoutineDraftStore.getState().draftRoutine.exercises;
    useRoutineDraftStore.getState().moveDraftExercise(-1, 0);
    useRoutineDraftStore.getState().moveDraftExercise(0, -1);
    useRoutineDraftStore.getState().moveDraftExercise(1, 2);
    useRoutineDraftStore.getState().moveDraftExercise(2, 1);
    useRoutineDraftStore.getState().moveDraftExercise(0, 0);

    const after = useRoutineDraftStore.getState().draftRoutine.exercises;
    expect(after).toBe(before);
    expect(after.map((e) => e.id)).toEqual([1, 2]);
  });

  it('toggles weight_mode and auto-fills weight_percent / weight using stance 1RM', () => {
    useRoutineDraftStore.getState().setDraftRoutine('Bench', [
      {
        id: 1,
        name: 'ベンチプレス',
        equipment: 'バーベル',
        weight_step: 2.5,
        weight_mode: 'weight',
        sets: [
          { id: 's1', set_number: 1, weight: 80, weight_percent: null, reps: 5, rpe: 8, stance: null, variation: null },
          { id: 's2', set_number: 2, weight: 90, weight_percent: null, reps: 3, rpe: 9, stance: 'ワイド', variation: 'ワイド' },
        ],
      },
    ]);

    const stance1rmMap = { default: 100, ワイド: 120 };
    useRoutineDraftStore.getState().setDraftExerciseWeightMode(0, 'percent', stance1rmMap, 70);

    let ex = useRoutineDraftStore.getState().draftRoutine.exercises[0];
    expect(ex.weight_mode).toBe('percent');
    expect(ex.sets[0].weight_percent).toBe(80);
    expect(ex.sets[1].weight_percent).toBe(75);

    // Update set 1 weight_percent and toggle back after clearing weight
    useRoutineDraftStore.getState().updateDraftSet(0, 0, { weight: null, weight_percent: 82 });
    useRoutineDraftStore.getState().setDraftExerciseWeightMode(0, 'weight', stance1rmMap, 70);

    ex = useRoutineDraftStore.getState().draftRoutine.exercises[0];
    expect(ex.weight_mode).toBe('weight');
    // 100 * 82% = 82 -> nearest 2.5 step is 82.5
    expect(ex.sets[0].weight).toBe(82.5);
  });
});
