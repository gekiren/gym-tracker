import { create } from 'zustand';
import {
  calculatePercentOf1RM,
  normalizeStanceKey,
  resolveWeightFrom1RMPercent,
} from '../utils/oneRmUtils';

export interface DraftExerciseSet {
  id: string;
  set_number: number;
  weight: number | null;
  weight_percent?: number | null;
  reps: number | null;
  rpe: number | null;
  speed?: number | null;
  incline?: number | null;
  work_seconds?: number | null;
  is_warmup?: boolean;
  side?: 'L' | 'R' | null;
  variation?: string | null;
  stance?: string | null;
}

const generateDraftUid = () => `${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 9)}`;

export interface DraftExercise {
  uid?: string;
  id: number;
  name: string;
  is_unilateral?: number;
  equipment?: string;
  muscle_group?: string;
  weight_step?: number;
  weight_mode?: 'weight' | 'percent';
  sets: DraftExerciseSet[];
}

export interface RoutineDraftState {
  draftRoutine: {
    title: string;
    exercises: DraftExercise[];
  };
  updateDraftTitle: (title: string) => void;
  addDraftExercise: (exercise: { id: number; name: string; is_unilateral?: number; equipment?: string; muscle_group?: string; weight_step?: number; default_stance?: string | null; default_variation?: string | null }) => void;
  removeDraftExercise: (index: number) => void;
  moveDraftExercise: (fromIndex: number, toIndex: number) => void;
  setDraftExerciseWeightMode: (
    exerciseIndex: number,
    mode: 'weight' | 'percent',
    max1rmByStance?: Record<string, number>,
    bodyWeight?: number | null
  ) => void;
  syncDraftExercisesMeta: (
    metaMap: Record<number, { equipment?: string; muscle_group?: string; weight_step?: number }>
  ) => void;
  addDraftSet: (exerciseIndex: number) => void;
  removeDraftSet: (exerciseIndex: number, setIndex: number) => void;
  updateDraftSet: (exerciseIndex: number, setIndex: number, changes: Partial<DraftExerciseSet>) => void;
  setDraftRoutine: (title: string, exercises: any[]) => void;
  clearDraft: () => void;
}

export const useRoutineDraftStore = create<RoutineDraftState>((set) => ({
  draftRoutine: { title: '', exercises: [] },
  updateDraftTitle: (title) => set((state) => ({
    draftRoutine: { ...state.draftRoutine, title }
  })),
  addDraftExercise: (exercise) => set((state) => {
    const initialStance = exercise.default_stance || exercise.default_variation || null;
    const defaultSet: DraftExerciseSet = {
      id: Math.random().toString(36).substring(7),
      set_number: 1,
      weight: null,
      weight_percent: null,
      reps: null,
      rpe: null,
      speed: null,
      incline: null,
      work_seconds: null,
      stance: initialStance,
      variation: initialStance
    };
    const enrichedExercise: DraftExercise = {
      uid: generateDraftUid(),
      id: exercise.id,
      name: exercise.name,
      is_unilateral: exercise.is_unilateral,
      equipment: exercise.equipment,
      muscle_group: exercise.muscle_group,
      weight_step: exercise.weight_step,
      weight_mode: 'weight',
      sets: [defaultSet]
    };
    return {
      draftRoutine: { ...state.draftRoutine, exercises: [...state.draftRoutine.exercises, enrichedExercise] }
    };
  }),
  removeDraftExercise: (index) => set((state) => ({
    draftRoutine: {
      ...state.draftRoutine,
      exercises: state.draftRoutine.exercises.filter((_, i) => i !== index)
    }
  })),
  moveDraftExercise: (fromIndex, toIndex) => set((state) => {
    const list = state.draftRoutine.exercises;
    if (
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= list.length ||
      toIndex >= list.length ||
      fromIndex === toIndex
    ) {
      return state;
    }
    const nextExercises = [...list];
    const [moved] = nextExercises.splice(fromIndex, 1);
    nextExercises.splice(toIndex, 0, moved);
    return {
      draftRoutine: { ...state.draftRoutine, exercises: nextExercises }
    };
  }),
  setDraftExerciseWeightMode: (exerciseIndex, mode, max1rmByStance, bodyWeight) => set((state) => {
    const nextExercises = state.draftRoutine.exercises.map((ex, idx) => {
      if (idx !== exerciseIndex) return ex;
      const nextSets = ex.sets.map((s) => {
        const stanceKey = normalizeStanceKey(s.stance, s.variation);
        const stance1RM = max1rmByStance?.[stanceKey] ?? null;
        if (mode === 'percent' && s.weight_percent == null && s.weight != null) {
          const pct = calculatePercentOf1RM(s.weight, stance1RM, ex.equipment, bodyWeight);
          return pct !== null ? { ...s, weight_percent: pct } : s;
        }
        if (mode === 'weight' && s.weight == null && s.weight_percent != null) {
          const w = resolveWeightFrom1RMPercent(
            s.weight_percent,
            stance1RM,
            ex.weight_step,
            ex.equipment,
            bodyWeight
          );
          return w !== null ? { ...s, weight: w } : s;
        }
        return s;
      });
      return { ...ex, weight_mode: mode, sets: nextSets };
    });
    return {
      draftRoutine: { ...state.draftRoutine, exercises: nextExercises }
    };
  }),
  syncDraftExercisesMeta: (metaMap) => set((state) => {
    let changed = false;
    const nextExercises = state.draftRoutine.exercises.map((ex) => {
      const meta = metaMap[ex.id];
      if (!meta) return ex;
      if (
        ex.equipment === meta.equipment &&
        ex.muscle_group === meta.muscle_group &&
        ex.weight_step === meta.weight_step
      ) {
        return ex;
      }
      changed = true;
      return {
        ...ex,
        equipment: meta.equipment ?? ex.equipment,
        muscle_group: meta.muscle_group ?? ex.muscle_group,
        weight_step: meta.weight_step ?? ex.weight_step,
      };
    });
    return changed ? { draftRoutine: { ...state.draftRoutine, exercises: nextExercises } } : state;
  }),
  addDraftSet: (exerciseIndex) => set((state) => {
    const nextExercises = state.draftRoutine.exercises.map((ex, idx) => {
      if (idx === exerciseIndex) {
        const lastSet = ex.sets[ex.sets.length - 1];
        const nextNum = lastSet ? lastSet.set_number + 1 : 1;
        const newSet: DraftExerciseSet = {
          id: Math.random().toString(36).substring(7),
          set_number: nextNum,
          weight: lastSet ? lastSet.weight : null,
          weight_percent: lastSet ? (lastSet.weight_percent ?? null) : null,
          reps: lastSet ? lastSet.reps : null,
          rpe: lastSet ? lastSet.rpe : null,
          speed: lastSet ? (lastSet.speed ?? null) : null,
          incline: lastSet ? (lastSet.incline ?? null) : null,
          work_seconds: lastSet ? (lastSet.work_seconds ?? null) : null,
          stance: lastSet ? (lastSet.stance ?? null) : null,
          variation: lastSet ? (lastSet.variation ?? null) : null
        };
        return { ...ex, sets: [...ex.sets, newSet] };
      }
      return ex;
    });
    return {
      draftRoutine: { ...state.draftRoutine, exercises: nextExercises }
    };
  }),
  removeDraftSet: (exerciseIndex, setIndex) => set((state) => {
    const nextExercises = state.draftRoutine.exercises.map((ex, idx) => {
      if (idx === exerciseIndex) {
        const remainingSets = ex.sets.filter((_, sIdx) => sIdx !== setIndex);
        const renumberedSets = remainingSets.map((s, sIdx) => ({
          ...s,
          set_number: sIdx + 1
        }));
        return { ...ex, sets: renumberedSets };
      }
      return ex;
    });
    return {
      draftRoutine: { ...state.draftRoutine, exercises: nextExercises }
    };
  }),
  updateDraftSet: (exerciseIndex, setIndex, changes) => set((state) => {
    const nextExercises = state.draftRoutine.exercises.map((ex, idx) => {
      if (idx === exerciseIndex) {
        const nextSets = ex.sets.map((s, sIdx) => {
          if (sIdx === setIndex) {
            return { ...s, ...changes };
          }
          return s;
        });
        return { ...ex, sets: nextSets };
      }
      return ex;
    });
    return {
      draftRoutine: { ...state.draftRoutine, exercises: nextExercises }
    };
  }),
  setDraftRoutine: (title, exercises) => set({
    draftRoutine: {
      title,
      exercises: exercises.map((ex: DraftExercise) => ({
        ...ex,
        weight_mode: ex.weight_mode === 'percent' ? 'percent' : 'weight',
        uid: ex.uid || generateDraftUid(),
      })),
    }
  }),
  clearDraft: () => set({
    draftRoutine: { title: '', exercises: [] }
  })
}));
