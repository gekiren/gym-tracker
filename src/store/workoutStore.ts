import { create } from 'zustand';
import { Vibration } from 'react-native';
import { scheduleRestTimer, cancelRestTimer } from '../utils/timer';
import { buildInitialSetsForExercise } from '../utils/workoutSetBuilder';
import { generateUUID } from '../utils/uuid';
import { isTreadmillExercise } from '../utils/exerciseUtils';
import { isAutoWarmupWeight, resolveWarmupThreshold } from '../utils/warmupUtils';
import { WorkoutSet } from '../db/types';
import { useSettingsStore, type AddSetStanceMode } from './settingsStore';
import {
  consumeSetHeartRateForCompletion,
  notifyRestFinishedForHeartRate,
} from '../utils/heartRateSessionBridge';
import type { PreviousRoutineWorkout, RoutineComparisonSummary } from '../utils/routineComparison';

const normalizeStance = (val?: string | null): string | null => {
  if (!val) return null;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : null;
};

export type SetRecord = {
  id: string; // temp id for UI
  set_number: number;
  weight: number | null;
  reps: number | null;
  rpe: number | null;
  prev_weight?: number | null;
  prev_reps?: number | null;
  speed?: number | null;
  incline?: number | null;
  prev_speed?: number | null;
  prev_incline?: number | null;
  prev_work_seconds?: number | null;
  completedAt?: number;
  is_completed: boolean;
  is_warmup?: boolean;
  is_warmup_manual?: boolean;
  rest_seconds?: number | null;
  work_seconds?: number | null;
  side?: 'L' | 'R' | null;
  variation?: string | null;
  stance?: string | null;
  start_heart_rate?: number | null;
  end_heart_rate?: number | null;
  avg_heart_rate?: number | null;
  max_heart_rate?: number | null;
  min_heart_rate?: number | null;
  recovery_heart_rate_delta?: number | null;
};

export type ActiveExercise = {
  id: string; // temp id string for active session
  exercise_id: number; // DB ID
  name: string;
  is_unilateral?: number;
  equipment?: string;
  muscle_group?: string;
  sets: SetRecord[];
  notes: string;
  personalRecords?: Record<string, Record<number, number>>;
  default_variation?: string | null;
  default_stance?: string | null;
  weight_step?: number;
  rest_seconds?: number | null;
  max_1rm?: number | null;
  max_1rm_by_stance?: Record<string, number>;
  warmup_threshold_percent?: number | null;
};

export interface WorkoutCompletionAchievement {
  streakDays: number;
  streakWeeks: number;
  weeklyWorkoutCount: number;
  is1RMUpdated: boolean;
  isVolumeUpdated: boolean;
  updated1RMs: { name: string; oldVal: number; newVal: number }[];
  updatedVolumes: { name: string; oldVal: number; newVal: number }[];
}

export interface WorkoutCompletionData {
  workout: {
    id: number;
    title: string;
    start_time: string;
    end_time: string;
    notes: string | null;
    calories: number | null;
    avg_heart_rate?: number | null;
    max_heart_rate?: number | null;
    min_heart_rate?: number | null;
    exercises: ActiveExercise[];
  };
  achievements: WorkoutCompletionAchievement;
  routineComparison?: RoutineComparisonSummary | null;
}

interface WorkoutState {
  isActive: boolean;
  isWorkoutStarted: boolean;
  startTime: string | null;
  title: string | null;
  routineId: number | null;
  previousRoutineWorkout: PreviousRoutineWorkout | null;
  workoutNotes: string;
  exercises: ActiveExercise[];
  startWorkout: (
    title: string,
    routineId?: number | null,
    previousRoutineWorkout?: PreviousRoutineWorkout | null
  ) => void;
  beginWorkoutTimer: () => void;
  updateWorkoutNotes: (notes: string) => void;
  updateExerciseNotes: (exerciseId: string, notes: string) => void;
  updateExerciseWeightStep: (exerciseId: string | number, weightStep: number) => void;
  updateExerciseRestSeconds: (exerciseId: string | number, restSeconds: number | null) => void;
  updateExerciseDefaultStance: (exerciseId: string | number, stance: string | null) => void;
  updateExerciseWarmupThreshold: (exerciseId: string | number, warmupThresholdPercent: number | null) => void;
  endWorkout: () => void;
  addExercise: (exercise: { id: number; name: string; previousSets?: Omit<WorkoutSet, 'id' | 'is_completed'>[]; personalRecords?: Record<string, Record<number, number>>; is_unilateral?: number; default_variation?: string | null; default_stance?: string | null; equipment?: string; muscle_group?: string; routineSets?: Omit<WorkoutSet, 'id' | 'is_completed'>[]; weight_step?: number; weight_mode?: 'weight' | 'percent'; rest_seconds?: number | null; max_1rm?: number | null; max_1rm_by_stance?: Record<string, number>; warmup_threshold_percent?: number | null; }, alwaysOneSet?: boolean) => void;
  removeExercise: (exerciseId: string) => void;
  addSet: (exerciseId: string, stanceMode?: AddSetStanceMode) => void;
  removeSet: (exerciseId: string, setId: string) => void;
  updateSet: (exerciseId: string, setId: string, changes: Partial<SetRecord>) => void;
  toggleSetWarmup: (exerciseId: string, setId: string) => void;
  toggleSetComplete: (exerciseId: string, setId: string, settings?: { autoRest: boolean, defaultRest: number, timerNotification: boolean, timerVibrate: boolean, individualRestEnabled?: boolean }) => void;

  // Rest Timer
  lastRestFinishedAt: number | null;
  restTimer: {
    isActive: boolean;
    remaining: number;
    endTime: number | null;
  };
  startRestTimer: (seconds: number, timerNotification?: boolean) => void;
  stopRestTimer: () => void;
  adjustRestTimer: (seconds: number, timerNotification?: boolean) => void;
  tickRestTimer: (timerVibrate?: boolean) => void;
  markWorkStart: () => void;

  hasUnsentCrashLog: boolean;
  setHasUnsentCrashLog: (hasLog: boolean) => void;

  shouldShowPaywall: boolean;
  setShouldShowPaywall: (show: boolean) => void;

  resetWorkoutState: () => void;
  lastWorkoutCompletion: WorkoutCompletionData | null;
  setLastWorkoutCompletion: (data: WorkoutCompletionData | null) => void;
}

export const useWorkoutStore = create<WorkoutState>((set, get) => ({
  isActive: false,
  isWorkoutStarted: false,
  startTime: null,
  title: null,
  routineId: null,
  previousRoutineWorkout: null,
  workoutNotes: '',
  exercises: [],
  lastWorkoutCompletion: null,
  setLastWorkoutCompletion: (lastWorkoutCompletion) => set({ lastWorkoutCompletion }),
  lastRestFinishedAt: null,
  restTimer: { isActive: false, remaining: 0, endTime: null },
  hasUnsentCrashLog: false,
  setHasUnsentCrashLog: (hasUnsentCrashLog) => set({ hasUnsentCrashLog }),

  shouldShowPaywall: false,
  setShouldShowPaywall: (shouldShowPaywall) => set({ shouldShowPaywall }),

  startWorkout: (title, routineId = null, previousRoutineWorkout = null) => {
    cancelRestTimer();
    set({
      isActive: true,
      isWorkoutStarted: false,
      startTime: null,
      title,
      routineId,
      previousRoutineWorkout,
      workoutNotes: '',
      exercises: [],
      lastRestFinishedAt: null,
      restTimer: { isActive: false, remaining: 0, endTime: null }
    });
  },

  beginWorkoutTimer: () => set({
    isWorkoutStarted: true,
    startTime: new Date().toISOString()
  }),

  updateWorkoutNotes: (notes) => set({ workoutNotes: notes }),

  updateExerciseNotes: (exerciseId, notes) => set((state) => ({
    exercises: state.exercises.map(ex => 
      ex.id === exerciseId ? { ...ex, notes } : ex
    )
  })),

  updateExerciseWeightStep: (exerciseId, weightStep) => set((state) => ({
    exercises: state.exercises.map(ex => 
      (ex.id === exerciseId || ex.exercise_id === exerciseId) ? { ...ex, weight_step: weightStep } : ex
    )
  })),

  updateExerciseRestSeconds: (exerciseId, restSeconds) => set((state) => ({
    exercises: state.exercises.map(ex => 
      (ex.id === exerciseId || ex.exercise_id === exerciseId) ? { ...ex, rest_seconds: restSeconds } : ex
    )
  })),

  updateExerciseDefaultStance: (exerciseId, stance) => set((state) => {
    const normalized = normalizeStance(stance);
    return {
      exercises: state.exercises.map(ex =>
        (ex.id === exerciseId || ex.exercise_id === exerciseId)
          ? { ...ex, default_stance: normalized, default_variation: normalized }
          : ex
      )
    };
  }),

  updateExerciseWarmupThreshold: (exerciseId, warmupThresholdPercent) => set((state) => ({
    exercises: state.exercises.map(ex =>
      (ex.id === exerciseId || ex.exercise_id === exerciseId)
        ? { ...ex, warmup_threshold_percent: warmupThresholdPercent }
        : ex
    )
  })),

  endWorkout: () => {
    cancelRestTimer();
    set({
      isActive: false,
      startTime: null,
      title: null,
      routineId: null,
      previousRoutineWorkout: null,
      workoutNotes: '',
      exercises: [],
      lastRestFinishedAt: null,
      restTimer: { isActive: false, remaining: 0, endTime: null }
    });
  },

  addExercise: (exercise, alwaysOneSet = false) => set((state) => {
    const appSettings = useSettingsStore.getState().settings;
    const initialSets = buildInitialSetsForExercise(exercise, alwaysOneSet, {
      warmupEnabled: !!appSettings.warmupEnabled,
      globalThresholdPercent: appSettings.warmupThresholdPercent ?? 60,
      bodyWeight: appSettings.bodyWeight ?? null,
    });
    const normalizedDefault =
      normalizeStance(exercise.default_stance) ??
      normalizeStance(exercise.default_variation);

    return {
      exercises: [
        ...state.exercises,
        {
          id: generateUUID(),
          exercise_id: exercise.id,
          name: exercise.name,
          is_unilateral: exercise.is_unilateral,
          equipment: exercise.equipment,
          muscle_group: exercise.muscle_group,
          sets: initialSets,
          notes: '',
          personalRecords: exercise.personalRecords || {},
          default_variation: normalizedDefault,
          default_stance: normalizedDefault,
          weight_step: exercise.weight_step ?? 2.5,
          rest_seconds: exercise.rest_seconds ?? null,
          max_1rm: exercise.max_1rm ?? null,
          max_1rm_by_stance: exercise.max_1rm_by_stance ?? {},
          warmup_threshold_percent: exercise.warmup_threshold_percent ?? null,
        }
      ]
    };
  }),

  removeExercise: (exerciseId) => set((state) => ({
    exercises: state.exercises.filter(ex => ex.id !== exerciseId)
  })),

  addSet: (exerciseId, stanceMode = 'default') => set((state) => {
    const appSettings = useSettingsStore.getState().settings;
    return {
    exercises: state.exercises.map(ex => {
      if (ex.id === exerciseId) {
        const lastSet = ex.sets[ex.sets.length - 1];
        const newSetNum = lastSet ? lastSet.set_number + 1 : 1;
        const defaultStance =
          normalizeStance(ex.default_stance) ??
          normalizeStance(ex.default_variation);
        const getSetStance = (s: SetRecord): string | null =>
          normalizeStance(s.stance) ?? normalizeStance(s.variation);
        const isAerobicOrTreadmill = ex.muscle_group === '有酸素' || isTreadmillExercise(ex.name);
        const canAutoWarmup = !!appSettings.warmupEnabled && !isAerobicOrTreadmill;
        const threshold = resolveWarmupThreshold(ex.warmup_threshold_percent, appSettings.warmupThresholdPercent ?? 60);
        const autoWarmupFor = (w: number | null | undefined) =>
          canAutoWarmup ? isAutoWarmupWeight(w, ex.max_1rm, threshold) : false;
        
        if (ex.is_unilateral) {
          const lastL = [...ex.sets].reverse().find(s => s.side === 'L');
          const lastR = [...ex.sets].reverse().find(s => s.side === 'R');
          const stanceL = stanceMode === 'previous'
            ? (lastL ? getSetStance(lastL) : (lastSet ? getSetStance(lastSet) : defaultStance))
            : defaultStance;
          const stanceR = stanceMode === 'previous'
            ? (lastR ? getSetStance(lastR) : (lastSet ? getSetStance(lastSet) : defaultStance))
            : defaultStance;
          const nextWeightL = lastL ? lastL.weight : (lastSet ? lastSet.weight : null);
          const nextPrevWeightL = lastL ? (lastL.weight ?? lastL.prev_weight ?? null) : (lastSet ? (lastSet.weight ?? lastSet.prev_weight ?? null) : null);
          const nextWeightR = lastR ? lastR.weight : (lastSet ? lastSet.weight : null);
          const nextPrevWeightR = lastR ? (lastR.weight ?? lastR.prev_weight ?? null) : (lastSet ? (lastSet.weight ?? lastSet.prev_weight ?? null) : null);
          return {
            ...ex,
            sets: [
              ...ex.sets,
              {
                id: generateUUID(),
                set_number: newSetNum,
                weight: nextWeightL,
                reps: lastL ? lastL.reps : (lastSet ? lastSet.reps : null),
                rpe: lastL ? lastL.rpe : (lastSet ? lastSet.rpe : null),
                speed: lastL ? lastL.speed : (lastSet ? lastSet.speed : null),
                incline: lastL ? lastL.incline : (lastSet ? lastSet.incline : null),
                prev_weight: nextPrevWeightL,
                prev_reps: lastL ? (lastL.reps ?? lastL.prev_reps ?? null) : (lastSet ? (lastSet.reps ?? lastSet.prev_reps ?? null) : null),
                prev_speed: lastL ? (lastL.speed ?? lastL.prev_speed ?? null) : (lastSet ? (lastSet.speed ?? lastSet.prev_speed ?? null) : null),
                prev_incline: lastL ? (lastL.incline ?? lastL.prev_incline ?? null) : (lastSet ? (lastSet.incline ?? lastSet.prev_incline ?? null) : null),
                prev_work_seconds: lastL ? (lastL.work_seconds ?? lastL.prev_work_seconds ?? null) : (lastSet ? (lastSet.work_seconds ?? lastSet.prev_work_seconds ?? null) : null),
                is_completed: false,
                is_warmup: autoWarmupFor(nextWeightL ?? nextPrevWeightL),
                is_warmup_manual: false,
                rest_seconds: null,
                work_seconds: null,
                side: 'L',
                variation: stanceL,
                stance: stanceL
              },
              {
                id: generateUUID(),
                set_number: newSetNum,
                weight: nextWeightR,
                reps: lastR ? lastR.reps : (lastSet ? lastSet.reps : null),
                rpe: lastR ? lastR.rpe : (lastSet ? lastSet.rpe : null),
                speed: lastR ? lastR.speed : (lastSet ? lastSet.speed : null),
                incline: lastR ? lastR.incline : (lastSet ? lastSet.incline : null),
                prev_weight: nextPrevWeightR,
                prev_reps: lastR ? (lastR.reps ?? lastR.prev_reps ?? null) : (lastSet ? (lastSet.reps ?? lastSet.prev_reps ?? null) : null),
                prev_speed: lastR ? (lastR.speed ?? lastR.prev_speed ?? null) : (lastSet ? (lastSet.speed ?? lastSet.prev_speed ?? null) : null),
                prev_incline: lastR ? (lastR.incline ?? lastR.prev_incline ?? null) : (lastSet ? (lastSet.incline ?? lastSet.prev_incline ?? null) : null),
                prev_work_seconds: lastR ? (lastR.work_seconds ?? lastR.prev_work_seconds ?? null) : (lastSet ? (lastSet.work_seconds ?? lastSet.prev_work_seconds ?? null) : null),
                is_completed: false,
                is_warmup: autoWarmupFor(nextWeightR ?? nextPrevWeightR),
                is_warmup_manual: false,
                rest_seconds: null,
                work_seconds: null,
                side: 'R',
                variation: stanceR,
                stance: stanceR
              }
            ]
          };
        } else {
          const nextStance = stanceMode === 'previous'
            ? (lastSet ? getSetStance(lastSet) : defaultStance)
            : defaultStance;
          const nextWeight = lastSet ? lastSet.weight : null;
          const nextPrevWeight = lastSet ? (lastSet.weight ?? lastSet.prev_weight ?? null) : null;
          return {
            ...ex,
            sets: [...ex.sets, {
              id: generateUUID(),
              set_number: newSetNum,
              weight: nextWeight,
              reps: lastSet ? lastSet.reps : null,
              rpe: lastSet ? lastSet.rpe : null,
              speed: lastSet ? lastSet.speed : null,
              incline: lastSet ? lastSet.incline : null,
              prev_weight: nextPrevWeight,
              prev_reps: lastSet ? (lastSet.reps ?? lastSet.prev_reps ?? null) : null,
              prev_speed: lastSet ? (lastSet.speed ?? lastSet.prev_speed ?? null) : null,
              prev_incline: lastSet ? (lastSet.incline ?? lastSet.prev_incline ?? null) : null,
              prev_work_seconds: lastSet ? (lastSet.work_seconds ?? lastSet.prev_work_seconds ?? null) : null,
              is_completed: false,
              is_warmup: autoWarmupFor(nextWeight ?? nextPrevWeight),
              is_warmup_manual: false,
              rest_seconds: null,
              work_seconds: null,
              variation: nextStance,
              stance: nextStance
            }]
          };
        }
      }
      return ex;
    })
  };
  }),

  removeSet: (exerciseId, setId) => set((state) => ({
    exercises: state.exercises.map(ex => {
      if (ex.id === exerciseId) {
        const targetSet = ex.sets.find(s => s.id === setId);
        if (!targetSet) return ex;
        const targetNumber = targetSet.set_number;
        const remainingSets = ex.sets.filter(s => s.set_number !== targetNumber);
        
        let currentNum = 1;
        let lastSeenNum = -1;
        const newSets = remainingSets.map(s => {
          if (s.set_number !== lastSeenNum) {
            lastSeenNum = s.set_number;
            const newNum = currentNum;
            currentNum++;
            return { ...s, set_number: newNum };
          } else {
            return { ...s, set_number: currentNum - 1 };
          }
        });

        return { ...ex, sets: newSets };
      }
      return ex;
    })
  })),

  updateSet: (exerciseId, setId, changes) => set((state) => {
    const appSettings = useSettingsStore.getState().settings;
    return {
      exercises: state.exercises.map(ex => {
        if (ex.id === exerciseId) {
          const isAerobicOrTreadmill = ex.muscle_group === '有酸素' || isTreadmillExercise(ex.name);
          const canAutoWarmup = !!appSettings.warmupEnabled && !isAerobicOrTreadmill;
          const threshold = resolveWarmupThreshold(ex.warmup_threshold_percent, appSettings.warmupThresholdPercent ?? 60);

          return {
            ...ex,
            sets: ex.sets.map(s => {
              if (s.id !== setId) return s;
              const next: SetRecord = { ...s, ...changes };
              if (
                canAutoWarmup &&
                changes.weight !== undefined &&
                changes.is_warmup === undefined &&
                !s.is_completed &&
                !s.is_warmup_manual
              ) {
                next.is_warmup = isAutoWarmupWeight(changes.weight, ex.max_1rm, threshold);
              }
              return next;
            })
          };
        }
        return ex;
      })
    };
  }),

  toggleSetWarmup: (exerciseId, setId) => set((state) => ({
    exercises: state.exercises.map(ex => {
      if (ex.id !== exerciseId) return ex;
      return {
        ...ex,
        sets: ex.sets.map(s => {
          if (s.id !== setId || s.is_completed) return s;
          return {
            ...s,
            is_warmup: !s.is_warmup,
            is_warmup_manual: true,
          };
        })
      };
    })
  })),

  toggleSetComplete: (exerciseId, setId, settings = { autoRest: false, defaultRest: 60, timerNotification: true, timerVibrate: true, individualRestEnabled: false }) => {
    const state = get();
    const ex = state.exercises.find(e => e.id === exerciseId);
    const sRecord = ex?.sets.find(s => s.id === setId);
    const willBeCompleted = sRecord ? !sRecord.is_completed : false;
    const isAerobicOrTreadmill = ex?.muscle_group === '有酸素' || isTreadmillExercise(ex?.name);

    let restSeconds: number | null = null;
    let workSeconds: number | null = null;
    const now = Date.now();
    const setHeartRate = willBeCompleted ? consumeSetHeartRateForCompletion() : null;

    if (willBeCompleted) {
      const allCompletedSets = state.exercises
        .flatMap(e => e.sets)
        .filter(s => s.is_completed && s.completedAt)
        .sort((a, b) => (a.completedAt || 0) - (b.completedAt || 0));
      
      const prevSet = allCompletedSets[allCompletedSets.length - 1];
      const prevTime = prevSet ? prevSet.completedAt : (state.startTime ? new Date(state.startTime).getTime(): null);
      const restFinishedTime = state.lastRestFinishedAt;

      if (prevTime) {
        if (restFinishedTime && restFinishedTime >= prevTime && restFinishedTime <= now) {
          const rawRest = Math.floor((restFinishedTime - prevTime) / 1000);
          const rawWork = Math.floor((now - restFinishedTime) / 1000);
          restSeconds = rawRest > 0 ? rawRest : null;
          workSeconds = rawWork > 0 ? rawWork : null;
        } else {
          restSeconds = null;
          const rawWork = Math.floor((now - prevTime) / 1000);
          workSeconds = rawWork > 0 ? rawWork : null;
        }
      } else {
        if (state.startTime) {
          const startTimeMs = new Date(state.startTime).getTime();
          const rawWork = Math.floor((now - startTimeMs) / 1000);
          workSeconds = rawWork > 0 ? rawWork : null;
        } else {
          workSeconds = null;
        }
      }
    }

    set((state) => ({
      exercises: state.exercises.map(ex => {
        if (ex.id === exerciseId) {
          return {
            ...ex,
            sets: ex.sets.map(s => {
              if (s.id === setId) {
                let finalWeight = s.weight;
                let finalReps = s.reps;
                let finalSpeed = s.speed;
                let finalIncline = s.incline;
                let finalWorkSecs = s.work_seconds;
                if (willBeCompleted) {
                  if (finalWeight === null && s.prev_weight != null) finalWeight = s.prev_weight;
                  if (finalReps === null && s.prev_reps != null) finalReps = s.prev_reps;
                  if (finalSpeed === null && s.prev_speed != null) finalSpeed = s.prev_speed;
                  if (finalIncline === null && s.prev_incline != null) finalIncline = s.prev_incline;
                  if (isAerobicOrTreadmill && (finalWorkSecs === null || finalWorkSecs === 0) && s.prev_work_seconds != null) {
                    finalWorkSecs = s.prev_work_seconds;
                  }
                }
                return { 
                  ...s, 
                  is_completed: willBeCompleted, 
                  weight: finalWeight,
                  reps: finalReps,
                  speed: finalSpeed,
                  incline: finalIncline,
                  completedAt: willBeCompleted ? now : undefined,
                  rest_seconds: willBeCompleted ? restSeconds : null,
                  work_seconds: willBeCompleted 
                    ? (isAerobicOrTreadmill ? finalWorkSecs : (s.work_seconds ?? workSeconds)) 
                    : null,
                  start_heart_rate: willBeCompleted ? (setHeartRate?.start_heart_rate ?? null) : null,
                  end_heart_rate: willBeCompleted ? (setHeartRate?.end_heart_rate ?? null) : null,
                  avg_heart_rate: willBeCompleted ? (setHeartRate?.avg_heart_rate ?? null) : null,
                  max_heart_rate: willBeCompleted ? (setHeartRate?.max_heart_rate ?? null) : null,
                  min_heart_rate: willBeCompleted ? (setHeartRate?.min_heart_rate ?? null) : null,
                  recovery_heart_rate_delta: willBeCompleted ? (setHeartRate?.recovery_heart_rate_delta ?? null) : null,
                };
              }
              return s;
            })
          };
        }
        return ex;
      })
    }));

    if (willBeCompleted && !state.isWorkoutStarted) {
      get().beginWorkoutTimer();
    }
    if (willBeCompleted && settings.autoRest) {
      let targetRestTime = settings.defaultRest;
      if (settings.individualRestEnabled && ex?.rest_seconds != null && ex.rest_seconds > 0) {
        targetRestTime = ex.rest_seconds;
      }
      get().startRestTimer(targetRestTime, settings.timerNotification);
    }
    if (!willBeCompleted) {
      cancelRestTimer();
      set({
        restTimer: { isActive: false, remaining: 0, endTime: null }
      });
    }
  },

  startRestTimer: (seconds, timerNotification = true) => {
    if (timerNotification) {
      scheduleRestTimer(seconds);
    } else {
      cancelRestTimer();
    }
    const endTime = Date.now() + seconds * 1000;
    set({
      restTimer: { isActive: true, remaining: seconds, endTime }
    });
  },
  stopRestTimer: () => {
    cancelRestTimer();
    notifyRestFinishedForHeartRate();
    set({
      lastRestFinishedAt: Date.now(),
      restTimer: { isActive: false, remaining: 0, endTime: null }
    });
  },
  adjustRestTimer: (seconds, timerNotification = true) => set((state) => {
    if (!state.restTimer.isActive || !state.restTimer.endTime) return state;
    const newEndTime = state.restTimer.endTime + (seconds * 1000);
    const newRemaining = Math.max(0, Math.ceil((newEndTime - Date.now()) / 1000));
    
    // Reschedule notification
    cancelRestTimer();
    if (newRemaining > 0 && timerNotification) {
      scheduleRestTimer(newRemaining);
    }

    return {
      restTimer: { 
        isActive: newRemaining > 0, 
        remaining: newRemaining,
        endTime: newRemaining > 0 ? newEndTime : null
      }
    };
  }),
   tickRestTimer: (timerVibrate = true) => set((state) => {
    if (!state.restTimer.isActive || !state.restTimer.endTime) return state;
    const now = Date.now();
    const nextRemaining = Math.ceil((state.restTimer.endTime - now) / 1000);
    
    if (nextRemaining <= 0) {
      if (timerVibrate) {
        Vibration.vibrate([0, 500, 200, 500]);
      }
      notifyRestFinishedForHeartRate();
      return { 
        lastRestFinishedAt: state.restTimer.endTime || now,
        restTimer: { isActive: false, remaining: 0, endTime: null } 
      };
    }

    // 残り3秒、2秒、1秒のカウントダウン予告バイブレーション
    if (timerVibrate && nextRemaining !== state.restTimer.remaining) {
      if (nextRemaining === 3 || nextRemaining === 2 || nextRemaining === 1) {
        Vibration.vibrate(60);
      }
    }

    return { restTimer: { isActive: true, remaining: nextRemaining, endTime: state.restTimer.endTime } };
  }),
  markWorkStart: () => {
    cancelRestTimer();
    notifyRestFinishedForHeartRate();
    set({
      lastRestFinishedAt: Date.now(),
      restTimer: { isActive: false, remaining: 0, endTime: null }
    });
  },

  resetWorkoutState: () => {
    cancelRestTimer();
    set({
      isActive: false,
      isWorkoutStarted: false,
      startTime: null,
      title: null,
      routineId: null,
      previousRoutineWorkout: null,
      workoutNotes: '',
      exercises: [],
      lastRestFinishedAt: null,
      hasUnsentCrashLog: false,
    });
  }
}));
