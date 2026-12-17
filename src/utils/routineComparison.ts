import { isTreadmillExercise } from './exerciseUtils';
import { calculateEffective1RM, formatVolume, roundVolume } from './workoutStats';

export interface PreviousRoutineSet {
  setNumber: number;
  weight: number | null;
  reps: number | null;
  rpe: number | null;
  speed: number | null;
  incline: number | null;
  workSeconds: number | null;
  stance: string | null;
  variation: string | null;
  side: string | null;
}

export interface PreviousRoutineExercise {
  workoutExerciseId: number;
  exerciseId: number;
  exerciseName: string;
  equipment?: string;
  muscleGroup?: string;
  notes: string | null;
  sets: PreviousRoutineSet[];
}

export interface PreviousRoutineWorkout {
  workoutId: number;
  title: string;
  startTime: string;
  endTime: string | null;
  durationMinutes: number | null;
  notes: string | null;
  matchedBy: 'routine_id' | 'title';
  exercises: PreviousRoutineExercise[];
}

export interface CurrentRoutineSetInput {
  set_number?: number;
  weight: number | null;
  reps: number | null;
  rpe?: number | null;
  speed?: number | null;
  incline?: number | null;
  work_seconds?: number | null;
  is_completed?: boolean | number;
  is_warmup?: boolean | number;
  side?: string | null;
  stance?: string | null;
  variation?: string | null;
}

export interface CurrentRoutineExerciseInput {
  id: string;
  exercise_id: number;
  name: string;
  equipment?: string;
  muscle_group?: string;
  sets: CurrentRoutineSetInput[];
}

export interface BestSetSummary {
  weight: number | null;
  reps: number | null;
}

export interface ExerciseComparisonSet {
  setNumber: number;
  weight: number | null;
  reps: number | null;
  rpe: number | null;
  speed: number | null;
  incline: number | null;
  workSeconds: number | null;
  side: string | null;
  stance: string | null;
}

export interface ExerciseRoutineComparison {
  key: string;
  currentTempId: string | null;
  exerciseId: number;
  exerciseName: string;
  equipment?: string;
  muscleGroup?: string;
  isAerobicOrTreadmill: boolean;
  status: 'matched' | 'new_in_current' | 'only_in_previous';
  hasCurrentCompleted: boolean;
  currentCompletedSets: ExerciseComparisonSet[];
  currentPlannedSetsCount: number;
  currentVolume: number;
  currentEffective1RM: number | null;
  currentBestSet: BestSetSummary | null;
  currentWorkSeconds: number;
  previousExercise: PreviousRoutineExercise | null;
  previousVolume: number;
  previousEffective1RM: number | null;
  previousBestSet: BestSetSummary | null;
  previousWorkSeconds: number;
  volumeDelta: number | null;
  volumeDeltaPercent: number | null;
  effective1RmDelta: number | null;
  workSecondsDelta: number | null;
}

export interface RoutineComparisonOptions {
  bodyWeight?: number | null;
  warmupEnabled?: boolean;
  currentDurationMinutes?: number | null;
}

export interface RoutineComparisonSummary {
  previousWorkoutId: number;
  previousTitle: string;
  previousStartTime: string;
  previousDurationMinutes: number | null;
  currentDurationMinutes: number | null;
  durationDeltaMinutes: number | null;
  matchedBy: 'routine_id' | 'title';
  currentCompletedVolume: number;
  previousTotalVolume: number;
  volumeDelta: number;
  volumeProgressPercent: number | null;
  matchedCompletedVolumeCurrent: number;
  matchedCompletedVolumePrevious: number;
  matchedVolumeDelta: number | null;
  matchedVolumeDeltaPercent: number | null;
  currentCompletedSets: number;
  currentPlannedSets: number;
  previousTotalSets: number;
  exerciseComparisons: ExerciseRoutineComparison[];
}

const isAerobicType = (name: string, muscleGroup?: string): boolean =>
  muscleGroup === '有酸素' || isTreadmillExercise(name);

const computeSetVolume = (
  weight: number | null | undefined,
  reps: number | null | undefined,
  equipment: string | undefined,
  bodyWeight: number | null | undefined
): number => {
  const bw = equipment === '自重' && bodyWeight ? bodyWeight : 0;
  return ((weight ?? 0) + bw) * (reps ?? 0);
};

const pickBestSet = (
  sets: ReadonlyArray<{ weight: number | null; reps: number | null }>,
  equipment: string | undefined,
  bodyWeight: number | null | undefined
): BestSetSummary | null => {
  let best: BestSetSummary | null = null;
  let bestScore = -1;

  for (const s of sets) {
    const r = s.reps ?? 0;
    const w = s.weight ?? 0;
    if (r <= 0 && w <= 0) continue;

    const effectiveWeight = w + (equipment === '自重' && bodyWeight ? bodyWeight : 0);
    const est1Rm = r <= 1 ? effectiveWeight : effectiveWeight * (1 + r / 30);
    const score = est1Rm > 0 ? est1Rm : r;

    if (score > bestScore) {
      bestScore = score;
      best = { weight: s.weight, reps: s.reps };
    }
  }

  return best;
};

const computeDeltaPercent = (delta: number, baseline: number): number | null => {
  if (!Number.isFinite(baseline) || baseline <= 0) return null;
  return Math.round((delta / baseline) * 1000) / 10;
};

/**
 * 現在のワークアウト（進行中/完了）と前回の同一マイルーティン実施記録を比較する純粋関数。
 */
export const computeRoutineComparison = (
  currentExercises: ReadonlyArray<CurrentRoutineExerciseInput>,
  previousWorkout: PreviousRoutineWorkout | null | undefined,
  options: RoutineComparisonOptions = {}
): RoutineComparisonSummary | null => {
  if (!previousWorkout) return null;

  const bodyWeight = options.bodyWeight ?? null;
  const warmupEnabled = Boolean(options.warmupEnabled);

  // 前回ルーティンの種目を exerciseId ごとにキュー化（同種目の複数回登場にも対応）
  const prevQueues = new Map<number, PreviousRoutineExercise[]>();
  for (const prevEx of previousWorkout.exercises) {
    const list = prevQueues.get(prevEx.exerciseId) || [];
    list.push(prevEx);
    prevQueues.set(prevEx.exerciseId, list);
  }
  const usedPrevIds = new Set<number>();

  let currentCompletedVolume = 0;
  let previousTotalVolume = 0;
  let matchedCompletedVolumeCurrent = 0;
  let matchedCompletedVolumePrevious = 0;
  let hasAnyMatchedCompleted = false;
  let currentCompletedSetsCount = 0;
  let currentPlannedSetsCount = 0;
  let previousTotalSetsCount = 0;

  const exerciseComparisons: ExerciseRoutineComparison[] = [];

  for (const curEx of currentExercises) {
    const queue = prevQueues.get(curEx.exercise_id);
    const matchedPrev = queue && queue.length > 0 ? queue.shift()! : null;
    if (matchedPrev) {
      usedPrevIds.add(matchedPrev.workoutExerciseId);
    }

    const isAerobicOrTreadmill = isAerobicType(curEx.name, curEx.muscle_group);

    const plannedWorkingSets = curEx.sets.filter((s) => !(warmupEnabled && s.is_warmup));
    const completedWorkingSets = plannedWorkingSets.filter((s) => Boolean(s.is_completed));

    currentPlannedSetsCount += plannedWorkingSets.length;
    currentCompletedSetsCount += completedWorkingSets.length;

    const currentCompletedMapped: ExerciseComparisonSet[] = completedWorkingSets.map((s, idx) => ({
      setNumber: s.set_number ?? idx + 1,
      weight: s.weight ?? null,
      reps: s.reps ?? null,
      rpe: s.rpe ?? null,
      speed: s.speed ?? null,
      incline: s.incline ?? null,
      workSeconds: s.work_seconds ?? null,
      side: s.side ?? null,
      stance: s.stance ?? s.variation ?? null,
    }));

    const currentExVol = isAerobicOrTreadmill
      ? 0
      : roundVolume(
          completedWorkingSets.reduce(
            (sum, s) => sum + computeSetVolume(s.weight, s.reps, curEx.equipment, bodyWeight),
            0
          )
        );
    const currentExWorkSecs = completedWorkingSets.reduce((sum, s) => sum + (s.work_seconds ?? 0), 0);
    const currentEff1RM = isAerobicOrTreadmill
      ? null
      : calculateEffective1RM(
          completedWorkingSets.map((s) => ({
            weight:
              s.weight != null
                ? s.weight + (curEx.equipment === '自重' && bodyWeight ? bodyWeight : 0)
                : null,
            reps: s.reps,
          }))
        );
    const currentBestSet = isAerobicOrTreadmill
      ? null
      : pickBestSet(completedWorkingSets, curEx.equipment, bodyWeight);

    currentCompletedVolume = roundVolume(currentCompletedVolume + currentExVol);

    let prevExVol = 0;
    let prevEff1RM: number | null = null;
    let prevBestSet: BestSetSummary | null = null;
    let prevExWorkSecs = 0;

    if (matchedPrev) {
      previousTotalSetsCount += matchedPrev.sets.length;
      if (!isAerobicOrTreadmill) {
        prevExVol = roundVolume(
          matchedPrev.sets.reduce(
            (sum, s) => sum + computeSetVolume(s.weight, s.reps, matchedPrev.equipment ?? curEx.equipment, bodyWeight),
            0
          )
        );
        prevEff1RM = calculateEffective1RM(
          matchedPrev.sets.map((s) => ({
            weight:
              s.weight != null
                ? s.weight + ((matchedPrev.equipment ?? curEx.equipment) === '自重' && bodyWeight ? bodyWeight : 0)
                : null,
            reps: s.reps,
          }))
        );
        prevBestSet = pickBestSet(matchedPrev.sets, matchedPrev.equipment ?? curEx.equipment, bodyWeight);
      } else {
        prevExWorkSecs = matchedPrev.sets.reduce((sum, s) => sum + (s.workSeconds ?? 0), 0);
      }
      previousTotalVolume = roundVolume(previousTotalVolume + prevExVol);
    }

    const hasCurrentCompleted = completedWorkingSets.length > 0;
    const isMatched = Boolean(matchedPrev);

    if (isMatched && hasCurrentCompleted && !isAerobicOrTreadmill) {
      hasAnyMatchedCompleted = true;
      matchedCompletedVolumeCurrent = roundVolume(matchedCompletedVolumeCurrent + currentExVol);
      matchedCompletedVolumePrevious = roundVolume(matchedCompletedVolumePrevious + prevExVol);
    }

    const volumeDelta =
      isMatched && !isAerobicOrTreadmill && hasCurrentCompleted
        ? roundVolume(currentExVol - prevExVol)
        : null;
    const volumeDeltaPercent =
      volumeDelta !== null ? computeDeltaPercent(volumeDelta, prevExVol) : null;
    const effective1RmDelta =
      isMatched && !isAerobicOrTreadmill && currentEff1RM !== null && prevEff1RM !== null
        ? Math.round((currentEff1RM - prevEff1RM) * 10) / 10
        : null;
    const workSecondsDelta =
      isMatched && isAerobicOrTreadmill && hasCurrentCompleted
        ? currentExWorkSecs - prevExWorkSecs
        : null;

    exerciseComparisons.push({
      key: curEx.id,
      currentTempId: curEx.id,
      exerciseId: curEx.exercise_id,
      exerciseName: curEx.name,
      equipment: curEx.equipment,
      muscleGroup: curEx.muscle_group,
      isAerobicOrTreadmill,
      status: isMatched ? 'matched' : 'new_in_current',
      hasCurrentCompleted,
      currentCompletedSets: currentCompletedMapped,
      currentPlannedSetsCount: plannedWorkingSets.length,
      currentVolume: currentExVol,
      currentEffective1RM: currentEff1RM,
      currentBestSet,
      currentWorkSeconds: currentExWorkSecs,
      previousExercise: matchedPrev,
      previousVolume: prevExVol,
      previousEffective1RM: prevEff1RM,
      previousBestSet: prevBestSet,
      previousWorkSeconds: prevExWorkSecs,
      volumeDelta,
      volumeDeltaPercent,
      effective1RmDelta,
      workSecondsDelta,
    });
  }

  // 前回ルーティンにあって今回のワークアウトに含まれていない種目
  for (const prevEx of previousWorkout.exercises) {
    if (usedPrevIds.has(prevEx.workoutExerciseId)) continue;

    const isAerobicOrTreadmill = isAerobicType(prevEx.exerciseName, prevEx.muscleGroup);
    previousTotalSetsCount += prevEx.sets.length;

    const prevExVol = isAerobicOrTreadmill
      ? 0
      : roundVolume(
          prevEx.sets.reduce(
            (sum, s) => sum + computeSetVolume(s.weight, s.reps, prevEx.equipment, bodyWeight),
            0
          )
        );
    const prevExWorkSecs = isAerobicOrTreadmill
      ? prevEx.sets.reduce((sum, s) => sum + (s.workSeconds ?? 0), 0)
      : 0;
    const prevEff1RM = isAerobicOrTreadmill
      ? null
      : calculateEffective1RM(
          prevEx.sets.map((s) => ({
            weight:
              s.weight != null
                ? s.weight + (prevEx.equipment === '自重' && bodyWeight ? bodyWeight : 0)
                : null,
            reps: s.reps,
          }))
        );
    const prevBestSet = isAerobicOrTreadmill
      ? null
      : pickBestSet(prevEx.sets, prevEx.equipment, bodyWeight);

    previousTotalVolume = roundVolume(previousTotalVolume + prevExVol);

    exerciseComparisons.push({
      key: `prev-${prevEx.workoutExerciseId}`,
      currentTempId: null,
      exerciseId: prevEx.exerciseId,
      exerciseName: prevEx.exerciseName,
      equipment: prevEx.equipment,
      muscleGroup: prevEx.muscleGroup,
      isAerobicOrTreadmill,
      status: 'only_in_previous',
      hasCurrentCompleted: false,
      currentCompletedSets: [],
      currentPlannedSetsCount: 0,
      currentVolume: 0,
      currentEffective1RM: null,
      currentBestSet: null,
      currentWorkSeconds: 0,
      previousExercise: prevEx,
      previousVolume: prevExVol,
      previousEffective1RM: prevEff1RM,
      previousBestSet: prevBestSet,
      previousWorkSeconds: prevExWorkSecs,
      volumeDelta: null,
      volumeDeltaPercent: null,
      effective1RmDelta: null,
      workSecondsDelta: null,
    });
  }

  const volumeDelta = roundVolume(currentCompletedVolume - previousTotalVolume);
  const volumeProgressPercent =
    previousTotalVolume > 0 ? Math.round((currentCompletedVolume / previousTotalVolume) * 100) : null;
  const matchedVolumeDelta = hasAnyMatchedCompleted
    ? roundVolume(matchedCompletedVolumeCurrent - matchedCompletedVolumePrevious)
    : null;
  const matchedVolumeDeltaPercent =
    matchedVolumeDelta !== null ? computeDeltaPercent(matchedVolumeDelta, matchedCompletedVolumePrevious) : null;

  const currentDurationMinutes = options.currentDurationMinutes ?? null;
  const durationDeltaMinutes =
    currentDurationMinutes !== null && previousWorkout.durationMinutes !== null
      ? currentDurationMinutes - previousWorkout.durationMinutes
      : null;

  return {
    previousWorkoutId: previousWorkout.workoutId,
    previousTitle: previousWorkout.title,
    previousStartTime: previousWorkout.startTime,
    previousDurationMinutes: previousWorkout.durationMinutes,
    currentDurationMinutes,
    durationDeltaMinutes,
    matchedBy: previousWorkout.matchedBy,
    currentCompletedVolume,
    previousTotalVolume,
    volumeDelta,
    volumeProgressPercent,
    matchedCompletedVolumeCurrent,
    matchedCompletedVolumePrevious,
    matchedVolumeDelta,
    matchedVolumeDeltaPercent,
    currentCompletedSets: currentCompletedSetsCount,
    currentPlannedSets: currentPlannedSetsCount,
    previousTotalSets: previousTotalSetsCount,
    exerciseComparisons,
  };
};

export const formatSignedVolumeDelta = (delta: number, weightUnit: string): string => {
  const rounded = roundVolume(delta);
  if (rounded > 0) return `+${formatVolume(rounded)} ${weightUnit}`;
  if (rounded < 0) return `-${formatVolume(Math.abs(rounded))} ${weightUnit}`;
  return `±0 ${weightUnit}`;
};

export const formatDurationSecondsCompact = (totalSeconds: number): string => {
  const abs = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(abs / 60);
  const secs = abs % 60;
  if (mins === 0) return `${secs}s`;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
};

export const formatSignedDurationSecondsDelta = (deltaSeconds: number): string => {
  if (deltaSeconds > 0) return `+${formatDurationSecondsCompact(deltaSeconds)}`;
  if (deltaSeconds < 0) return `-${formatDurationSecondsCompact(Math.abs(deltaSeconds))}`;
  return '±0s';
};

export const formatRoutineSetsCompact = (
  sets: ReadonlyArray<{
    weight: number | null;
    reps: number | null;
    speed?: number | null;
    workSeconds?: number | null;
    work_seconds?: number | null;
  }>,
  isAerobicOrTreadmill: boolean,
  maxItems: number = 4
): string => {
  if (sets.length === 0) return '-';

  const formatted = sets.slice(0, maxItems).map((s) => {
    if (isAerobicOrTreadmill) {
      const secs = s.workSeconds ?? s.work_seconds ?? null;
      const timeStr = secs != null && secs > 0 ? formatDurationSecondsCompact(secs) : '-';
      if (s.speed != null && s.speed > 0) {
        return `${s.speed}km/h·${timeStr}`;
      }
      return timeStr;
    }
    const wStr = s.weight != null ? `${s.weight}` : '-';
    const rStr = s.reps != null ? `${s.reps}` : '-';
    return `${wStr}×${rStr}`;
  });

  if (sets.length > maxItems) {
    formatted.push(`+${sets.length - maxItems}`);
  }
  return formatted.join(', ');
};

export const formatRoutineShortDate = (isoDate: string): string => {
  const d = new Date(isoDate);
  if (isNaN(d.getTime())) return '';
  const m = d.getMonth() + 1;
  const day = d.getDate();
  return `${m}/${day}`;
};
