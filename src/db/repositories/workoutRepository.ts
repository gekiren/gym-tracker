import { format } from 'date-fns';
import { getDB, getDBPromise, withDBQueue } from '../connection';
import {
  invalidateExerciseDetailCache,
  ExerciseChartSummaryRow,
  ExerciseHistoryEntry,
} from '../exerciseDetailCache';
import { triggerDebouncedDataBackup } from '../dbBackupService';
import { triggerDebouncedDriveUpload } from '../../services/googleDrive/driveSyncTrigger';
import { translateExercise } from '../../i18n';
import { WorkoutExercise, WorkoutRow, WorkoutExerciseRow, WorkoutSetRow, WorkoutSet, WorkoutWithStats, FullWorkoutData } from '../types';
import { isTreadmillExercise } from '../../utils/exerciseUtils';
import { calculateEffective1RM, calculateRM, calculateWorkoutPRStats, RawWorkoutSetRow, roundVolume, WorkoutPRStat } from '../../utils/workoutStats';
import { calculateSingleSet1RM, normalizeStanceKey } from '../../utils/oneRmUtils';
import { PreviousRoutineExercise, PreviousRoutineWorkout } from '../../utils/routineComparison';

export const saveWorkout = async (
  title: string,
  startTime: string,
  endTime: string,
  notes: string | null,
  exercises: WorkoutExercise[],
  calories: number | null = null,
  avgHeartRate: number | null = null,
  maxHeartRate: number | null = null,
  caloriesBurned: number | null = null,
  routineId: number | null = null,
  minHeartRate: number | null = null
): Promise<number> => {
  const conn = getDB();
  let workoutId = 0;

  const sanitizeNum = (val: any): number | null => {
    if (val === null || val === undefined || val === '') return null;
    const num = Number(val);
    return isNaN(num) ? null : num;
  };

  const safeCalories = sanitizeNum(calories ?? caloriesBurned);
  const safeAvgHR = sanitizeNum(avgHeartRate);
  const safeMaxHR = sanitizeNum(maxHeartRate);
  const safeMinHR = sanitizeNum(minHeartRate);
  const safeCalBurned = sanitizeNum(caloriesBurned ?? calories);
  const safeRoutineId = typeof routineId === 'number' && Number.isFinite(routineId) ? routineId : null;

  await conn.withTransactionAsync(async () => {
    const wResult = await conn.runAsync(
      'INSERT INTO workouts (title, start_time, end_time, notes, calories, avg_heart_rate, max_heart_rate, min_heart_rate, calories_burned, routine_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [title, startTime, endTime, notes, safeCalories, safeAvgHR, safeMaxHR, safeMinHR, safeCalBurned, safeRoutineId]
    );
    
    workoutId = wResult.lastInsertRowId;
    let order = 0;

    for (const ex of exercises) {
      const completedSets = ex.sets.filter(set => !!set.is_completed);
      if (completedSets.length === 0) continue;

      const waResult = await conn.runAsync(
        'INSERT INTO workout_exercises (workout_id, exercise_id, sort_order, notes) VALUES (?, ?, ?, ?)',
        [workoutId, ex.exercise_id, order++, ex.notes || null]
      );
      const weId = waResult.lastInsertRowId;

      for (const set of completedSets) {
        const safeWeight = sanitizeNum(set.weight);
        const safeReps = sanitizeNum(set.reps);
        const safeRpe = sanitizeNum(set.rpe);
        const safeRestSecs = sanitizeNum(set.rest_seconds);
        const safeWorkSecs = sanitizeNum(set.work_seconds);
        const safeSpeed = sanitizeNum(set.speed);
        const safeIncline = sanitizeNum(set.incline);
        const safeStartHR = sanitizeNum(set.start_heart_rate);
        const safeEndHR = sanitizeNum(set.end_heart_rate);
        const safeSetAvgHR = sanitizeNum(set.avg_heart_rate);
        const safeSetMaxHR = sanitizeNum(set.max_heart_rate);
        const safeSetMinHR = sanitizeNum(set.min_heart_rate);
        const safeRecoveryDeltaHR = sanitizeNum(set.recovery_heart_rate_delta);

        await conn.runAsync(
          'INSERT INTO workout_sets (workout_exercise_id, set_number, reps, weight, rpe, is_completed, is_warmup, rest_seconds, work_seconds, speed, incline, side, variation, stance, start_heart_rate, end_heart_rate, avg_heart_rate, max_heart_rate, min_heart_rate, recovery_heart_rate_delta) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [
            weId, 
            set.set_number, 
            safeReps, 
            safeWeight, 
            safeRpe, 
            1, 
            set.is_warmup ? 1 : 0,
            safeRestSecs, 
            safeWorkSecs, 
            safeSpeed,
            safeIncline,
            set.side || null, 
            set.variation || null, 
            set.stance || null,
            safeStartHR,
            safeEndHR,
            safeSetAvgHR,
            safeSetMaxHR,
            safeSetMinHR,
            safeRecoveryDeltaHR
          ]
        );
      }
    }
  });

  for (const ex of exercises) {
    invalidateExerciseDetailCache(ex.exercise_id);
  }

  // ワークアウト保存完了後の非同期バックアップ（3秒デバウンスで退避）＆Google Driveへ速やかに反映
  triggerDebouncedDataBackup('workout_save', 3000);
  triggerDebouncedDriveUpload('workout_save', 1000);

  return workoutId;
};

export const prefetchWorkoutCompletionData = async (exerciseIds: number[]) => {
  const conn = getDB();
  
  const workouts = await conn.getAllAsync<{ start_time: string }>(
    'SELECT start_time FROM workouts ORDER BY start_time DESC'
  );
  
  let pastSets: { workout_id: number; start_time: string; exercise_id: number; reps: number | null; weight: number | null; variation: string | null }[] = [];
  if (exerciseIds.length > 0) {
    const placeholders = exerciseIds.map(() => '?').join(',');
    pastSets = await conn.getAllAsync<typeof pastSets[0]>(
      `SELECT w.id as workout_id, w.start_time, we.exercise_id, ws.reps, ws.weight, ws.variation
       FROM workout_sets ws
       JOIN workout_exercises we ON ws.workout_exercise_id = we.id
       JOIN workouts w ON we.workout_id = w.id
       WHERE we.exercise_id IN (${placeholders}) AND ws.is_completed = 1 AND COALESCE(ws.is_warmup, 0) = 0 AND ws.reps IS NOT NULL AND ws.weight IS NOT NULL`,
      exerciseIds
    );
  }

  return {
    workouts,
    pastSets
  };
};

interface RawExerciseHistoryRow {
  workout_id: number;
  start_time: string;
  set_number: number;
  reps: number | null;
  weight: number | null;
  rpe: number | null;
  rest_seconds: number | null;
  work_seconds: number | null;
  speed: number | null;
  incline: number | null;
  side: string | null;
  variation: string | null;
  stance: string | null;
}

const groupExerciseHistoryRows = (
  rows: RawExerciseHistoryRow[],
  orderedWorkouts?: { workout_id: number; start_time: string }[]
): ExerciseHistoryEntry[] => {
  const historyMap = new Map<number, ExerciseHistoryEntry>();

  if (orderedWorkouts) {
    for (const w of orderedWorkouts) {
      historyMap.set(w.workout_id, {
        workout_id: w.workout_id,
        start_time: w.start_time,
        sets: []
      });
    }
  }

  for (const row of rows) {
    if (!historyMap.has(row.workout_id)) {
      historyMap.set(row.workout_id, {
        workout_id: row.workout_id,
        start_time: row.start_time,
        sets: []
      });
    }
    historyMap.get(row.workout_id)!.sets.push({
      set_number: row.set_number,
      reps: row.reps,
      weight: row.weight,
      rpe: row.rpe,
      rest_seconds: row.rest_seconds,
      work_seconds: row.work_seconds,
      speed: row.speed,
      incline: row.incline,
      side: row.side,
      variation: row.variation,
      stance: row.stance
    });
  }

  return Array.from(historyMap.values());
};

export const getExerciseHistory = async (exerciseId: number): Promise<ExerciseHistoryEntry[]> => {
  const conn = getDB();
  const rows = await conn.getAllAsync<RawExerciseHistoryRow>(`
    SELECT w.id as workout_id, w.start_time, ws.set_number, ws.reps, ws.weight, ws.rpe, ws.rest_seconds, ws.work_seconds, ws.speed, ws.incline, ws.side, ws.variation, ws.stance
    FROM workout_sets ws
    JOIN workout_exercises we ON ws.workout_exercise_id = we.id
    JOIN workouts w ON we.workout_id = w.id
    WHERE we.exercise_id = ? AND ws.is_completed = 1 AND COALESCE(ws.is_warmup, 0) = 0
    ORDER BY w.start_time DESC, ws.set_number ASC
  `, [exerciseId]);

  return groupExerciseHistoryRows(rows);
};

export const getExerciseHistoryCount = async (exerciseId: number): Promise<number> => {
  const conn = getDB();
  const row = await conn.getFirstAsync<{ count: number }>(`
    SELECT COUNT(DISTINCT we.workout_id) as count
    FROM workout_exercises we
    JOIN workout_sets ws ON ws.workout_exercise_id = we.id
    WHERE we.exercise_id = ? AND ws.is_completed = 1 AND COALESCE(ws.is_warmup, 0) = 0
  `, [exerciseId]);

  return row?.count ?? 0;
};

export const getExerciseHistoryPaginated = async (
  exerciseId: number,
  limit: number = 10,
  offset: number = 0
): Promise<ExerciseHistoryEntry[]> => {
  const conn = getDB();
  const targetWorkouts = await conn.getAllAsync<{ workout_id: number; start_time: string }>(`
    SELECT w.id as workout_id, w.start_time
    FROM workout_exercises we
    JOIN workouts w ON we.workout_id = w.id
    JOIN workout_sets ws ON ws.workout_exercise_id = we.id
    WHERE we.exercise_id = ? AND ws.is_completed = 1 AND COALESCE(ws.is_warmup, 0) = 0
    GROUP BY w.id
    ORDER BY w.start_time DESC
    LIMIT ? OFFSET ?
  `, [exerciseId, limit, offset]);

  if (targetWorkouts.length === 0) return [];

  const workoutIds = targetWorkouts.map(w => w.workout_id);
  const placeholders = workoutIds.map(() => '?').join(',');

  const rows = await conn.getAllAsync<RawExerciseHistoryRow>(`
    SELECT w.id as workout_id, w.start_time, ws.set_number, ws.reps, ws.weight, ws.rpe, ws.rest_seconds, ws.work_seconds, ws.speed, ws.incline, ws.side, ws.variation, ws.stance
    FROM workout_sets ws
    JOIN workout_exercises we ON ws.workout_exercise_id = we.id
    JOIN workouts w ON we.workout_id = w.id
    WHERE we.exercise_id = ? AND we.workout_id IN (${placeholders}) AND ws.is_completed = 1 AND COALESCE(ws.is_warmup, 0) = 0
    ORDER BY w.start_time DESC, ws.set_number ASC
  `, [exerciseId, ...workoutIds]);

  return groupExerciseHistoryRows(rows, targetWorkouts);
};

export const getExerciseChartSummary = async (
  exerciseId: number,
  stance: string = 'all'
): Promise<ExerciseChartSummaryRow[]> => {
  const conn = getDB();
  const hasStanceFilter = stance !== 'all';
  const params: (number | string)[] = hasStanceFilter ? [exerciseId, stance] : [exerciseId];
  const stanceCondition = hasStanceFilter
    ? "AND COALESCE(NULLIF(TRIM(ws.stance), ''), NULLIF(TRIM(ws.variation), ''), 'default') = ?"
    : '';

  const rows = await conn.getAllAsync<{
    workout_id: number;
    start_time: string;
    weight: number | null;
    reps: number | null;
    work_seconds: number | null;
    rest_seconds: number | null;
  }>(`
    SELECT
      w.id as workout_id,
      w.start_time,
      ws.weight,
      ws.reps,
      ws.work_seconds,
      ws.rest_seconds
    FROM workout_sets ws
    JOIN workout_exercises we ON ws.workout_exercise_id = we.id
    JOIN workouts w ON we.workout_id = w.id
    WHERE we.exercise_id = ? AND ws.is_completed = 1 AND COALESCE(ws.is_warmup, 0) = 0
      ${stanceCondition}
    ORDER BY w.start_time DESC, ws.set_number ASC
  `, params);

  const grouped = new Map<
    number,
    {
      workout_id: number;
      start_time: string;
      volume: number;
      sets_count: number;
      max_1rm: number;
      max_weight: number;
      total_secs: number;
      sets: { weight: number | null; reps: number | null }[];
    }
  >();

  for (const row of rows) {
    let entry = grouped.get(row.workout_id);
    if (!entry) {
      entry = {
        workout_id: row.workout_id,
        start_time: row.start_time,
        volume: 0,
        sets_count: 0,
        max_1rm: 0,
        max_weight: 0,
        total_secs: 0,
        sets: [],
      };
      grouped.set(row.workout_id, entry);
    }

    const w = row.weight ?? 0;
    const r = row.reps ?? 0;
    entry.volume += w * r;
    entry.sets_count += 1;
    entry.total_secs += (row.work_seconds ?? 0) + (row.rest_seconds ?? 0);

    if (w > 0) {
      if (w > entry.max_weight) entry.max_weight = w;
      if (r > 0) {
        const rm = calculateRM(w, r) ?? 0;
        if (rm > entry.max_1rm) entry.max_1rm = rm;
      }
    }

    entry.sets.push({ weight: row.weight, reps: row.reps });
  }

  return Array.from(grouped.values()).map((entry) => ({
    workout_id: entry.workout_id,
    start_time: entry.start_time,
    volume: roundVolume(entry.volume),
    sets_count: entry.sets_count,
    max_1rm: entry.max_1rm,
    effective_1rm: calculateEffective1RM(entry.sets) ?? 0,
    max_weight: entry.max_weight,
    total_secs: entry.total_secs,
  }));
};

export const getExerciseAvailableStances = async (exerciseId: number): Promise<string[]> => {
  const conn = getDB();
  const rows = await conn.getAllAsync<{ stance: string }>(`
    SELECT DISTINCT COALESCE(NULLIF(TRIM(ws.stance), ''), NULLIF(TRIM(ws.variation), ''), 'default') as stance
    FROM workout_sets ws
    JOIN workout_exercises we ON ws.workout_exercise_id = we.id
    WHERE we.exercise_id = ? AND ws.is_completed = 1 AND COALESCE(ws.is_warmup, 0) = 0
  `, [exerciseId]);

  return rows.map(r => r.stance);
};

export const getExercisePRTimeline = async (
  exerciseId: number,
  reps: number,
  variation: string,
  limit: number = 10
): Promise<{ date: string; weight: number }[]> => {
  const conn = getDB();
  const rows = await conn.getAllAsync<{ start_time: string; max_weight: number }>(`
    SELECT w.start_time, MAX(ws.weight) as max_weight
    FROM workout_sets ws
    JOIN workout_exercises we ON ws.workout_exercise_id = we.id
    JOIN workouts w ON we.workout_id = w.id
    WHERE we.exercise_id = ?
      AND ws.is_completed = 1
      AND COALESCE(ws.is_warmup, 0) = 0
      AND ws.reps = ?
      AND ws.weight IS NOT NULL AND ws.weight > 0
      AND COALESCE(NULLIF(TRIM(ws.stance), ''), NULLIF(TRIM(ws.variation), ''), 'default') = ?
    GROUP BY w.id
    ORDER BY w.start_time DESC
    LIMIT ?
  `, [exerciseId, reps, variation, limit]);

  return rows.reverse().map(row => {
    const d = new Date(row.start_time);
    const dateStr = isNaN(d.getTime()) ? '' : `${d.getMonth() + 1}/${d.getDate()}`;
    return {
      date: dateStr,
      weight: row.max_weight
    };
  });
};

export const getExerciseCalendarDates = async (exerciseId: number): Promise<string[]> => {
  const conn = getDB();
  const rows = await conn.getAllAsync<{ start_time: string }>(`
    SELECT DISTINCT w.start_time
    FROM workout_exercises we
    JOIN workouts w ON we.workout_id = w.id
    JOIN workout_sets ws ON ws.workout_exercise_id = we.id
    WHERE we.exercise_id = ? AND ws.is_completed = 1 AND COALESCE(ws.is_warmup, 0) = 0
    ORDER BY w.start_time DESC
  `, [exerciseId]);

  const dateSet = new Set<string>();
  for (const row of rows) {
    const d = new Date(row.start_time);
    if (!isNaN(d.getTime())) {
      dateSet.add(format(d, 'yyyy-MM-dd'));
    }
  }
  return Array.from(dateSet);
};

export const getExerciseMonthSummary = async (
  exerciseId: number,
  startIso: string,
  endIso: string
): Promise<{ count: number; volume: number; set_count: number }> => {
  const conn = getDB();
  const startDate = new Date(startIso);
  const endDate = new Date(endIso);

  // タイムゾーン境界による文字列比較ズレを防ぐため、SQLでは前後2日の余裕を持たせて絞り、JS側で厳密判定する
  const marginMs = 48 * 60 * 60 * 1000;
  const queryStart = new Date(startDate.getTime() - marginMs).toISOString().slice(0, 10);
  const queryEnd = new Date(endDate.getTime() + marginMs).toISOString().slice(0, 10) + '\uffff';

  const rows = await conn.getAllAsync<{
    start_time: string;
    volume: number;
    set_count: number;
  }>(`
    SELECT
      w.start_time,
      SUM(COALESCE(ws.weight, 0) * COALESCE(ws.reps, 0)) as volume,
      COUNT(ws.id) as set_count
    FROM workout_sets ws
    JOIN workout_exercises we ON ws.workout_exercise_id = we.id
    JOIN workouts w ON we.workout_id = w.id
    WHERE we.exercise_id = ?
      AND ws.is_completed = 1
      AND COALESCE(ws.is_warmup, 0) = 0
      AND w.start_time >= ?
      AND w.start_time <= ?
    GROUP BY w.id
  `, [exerciseId, queryStart, queryEnd]);

  let count = 0;
  let volume = 0;
  let set_count = 0;

  for (const row of rows) {
    const d = new Date(row.start_time);
    if (!isNaN(d.getTime()) && d >= startDate && d <= endDate) {
      count++;
      volume += row.volume || 0;
      set_count += row.set_count || 0;
    }
  }

  return { count, volume: roundVolume(volume), set_count };
};

export const getPreviousWorkoutSets = async (exerciseId: number) => {
  const conn = getDB();
  const recentEx = await conn.getFirstAsync<{ id: number }>(`
    SELECT we.id 
    FROM workout_exercises we
    JOIN workouts w ON we.workout_id = w.id
    WHERE we.exercise_id = ?
    ORDER BY w.start_time DESC
    LIMIT 1
  `, [exerciseId]);

  if (!recentEx) return [];

  const sets = await conn.getAllAsync<WorkoutSet>(`
    SELECT set_number, weight, reps, rpe, is_warmup, rest_seconds, work_seconds, speed, incline, side, variation, stance
    FROM workout_sets 
    WHERE workout_exercise_id = ? AND is_completed = 1
    ORDER BY set_number ASC, id ASC
  `, [recentEx.id]);

  return sets;
};

export const getExerciseMax1RM = async (exerciseId: number): Promise<number | null> => {
  const conn = getDB();
  const row = await conn.getFirstAsync<{ max_1rm: number | null }>(`
    SELECT MAX(
      CASE
        WHEN ws.weight IS NOT NULL AND ws.weight > 0 AND ws.reps = 1 THEN ws.weight
        WHEN ws.weight IS NOT NULL AND ws.weight > 0 AND ws.reps > 1 THEN ROUND(ws.weight * (1.0 + (ws.reps / 30.0)))
        ELSE NULL
      END
    ) as max_1rm
    FROM workout_sets ws
    JOIN workout_exercises we ON ws.workout_exercise_id = we.id
    WHERE we.exercise_id = ? AND ws.is_completed = 1 AND COALESCE(ws.is_warmup, 0) = 0
  `, [exerciseId]);

  return row?.max_1rm && row.max_1rm > 0 ? row.max_1rm : null;
};

/**
 * 複数種目について、スタンス別の過去最大推定1RM（整数丸め・自重体重加算対応）を一括取得する。
 * 該当スタンスに過去記録がない場合はフォールバックせずキーを含めない。
 */
export const getExerciseMax1RMByStanceMap = async (
  exerciseIds: number[],
  bodyWeight?: number | null
): Promise<Record<number, Record<string, number>>> => {
  const uniqueIds = Array.from(new Set(exerciseIds.filter(id => Number.isFinite(id) && id > 0)));
  if (uniqueIds.length === 0) return {};

  const conn = getDB();
  const placeholders = uniqueIds.map(() => '?').join(',');
  const rows = await conn.getAllAsync<{
    exercise_id: number;
    equipment: string | null;
    weight: number | null;
    reps: number | null;
    stance: string | null;
    variation: string | null;
  }>(`
    SELECT
      we.exercise_id,
      e.equipment,
      ws.weight,
      ws.reps,
      ws.stance,
      ws.variation
    FROM workout_sets ws
    JOIN workout_exercises we ON ws.workout_exercise_id = we.id
    JOIN exercises e ON we.exercise_id = e.id
    WHERE we.exercise_id IN (${placeholders})
      AND ws.is_completed = 1
      AND COALESCE(ws.is_warmup, 0) = 0
      AND ws.reps IS NOT NULL
      AND ws.reps > 0
  `, uniqueIds);

  const result: Record<number, Record<string, number>> = {};
  for (const row of rows) {
    const rm = calculateSingleSet1RM(row.weight, row.reps, row.equipment, bodyWeight);
    if (rm === null || rm <= 0) continue;

    const stanceKey = normalizeStanceKey(row.stance, row.variation);
    if (!result[row.exercise_id]) {
      result[row.exercise_id] = {};
    }
    const prev = result[row.exercise_id][stanceKey] ?? 0;
    if (rm > prev) {
      result[row.exercise_id][stanceKey] = rm;
    }
  }

  return result;
};

export const getExerciseMax1RMByStance = async (
  exerciseId: number,
  bodyWeight?: number | null
): Promise<Record<string, number>> => {
  const map = await getExerciseMax1RMByStanceMap([exerciseId], bodyWeight);
  return map[exerciseId] || {};
};

export const getPersonalRecords = async (exerciseId: number) => {
  const conn = getDB();
  const rows = await conn.getAllAsync<{ reps: number; max_weight: number; variation: string | null }>(`
    SELECT ws.reps, MAX(ws.weight) as max_weight, COALESCE(NULLIF(ws.stance, ''), NULLIF(ws.variation, '')) as variation
    FROM workout_sets ws
    JOIN workout_exercises we ON ws.workout_exercise_id = we.id
    WHERE we.exercise_id = ? AND ws.is_completed = 1 AND COALESCE(ws.is_warmup, 0) = 0 AND ws.reps IS NOT NULL AND ws.weight IS NOT NULL
    GROUP BY COALESCE(NULLIF(ws.stance, ''), NULLIF(ws.variation, '')), ws.reps
    ORDER BY variation ASC, ws.reps ASC
  `, [exerciseId]);
  
  const prMap: Record<string, Record<number, number>> = {};
  for (const row of rows) {
    if (row.reps > 0) {
      const varKey = row.variation || 'default';
      if (!prMap[varKey]) {
        prMap[varKey] = {};
      }
      prMap[varKey][row.reps] = row.max_weight;
    }
  }
  return prMap;
};

export const deleteWorkout = async (id: number) => {
  const conn = getDB();
  await conn.runAsync('DELETE FROM workouts WHERE id = ?', [id]);
  invalidateExerciseDetailCache();
  triggerDebouncedDriveUpload('workout_delete', 10000);
};

export const loadFullWorkoutData = async (
  workoutId: number,
  options?: { includeWarmup?: boolean }
): Promise<FullWorkoutData | null> => {
  const db = getDB();
  const includeWarmup = options?.includeWarmup ?? false;
  const workoutRow = await db.getFirstAsync<WorkoutRow>('SELECT * FROM workouts WHERE id = ?', [workoutId]);
  if (!workoutRow) return null;

  const exercisesRows = await db.getAllAsync<WorkoutExerciseRow>(
    'SELECT we.id as workout_exercise_id, e.id as exercise_id, e.name as exercise_name, e.equipment, e.muscle_group, e.weight_step, we.notes FROM workout_exercises we JOIN exercises e ON we.exercise_id = e.id WHERE we.workout_id = ? ORDER BY we.sort_order',
    [workoutId]
  );
  
  if (exercisesRows.length === 0) {
    return {
      id: workoutRow.id,
      title: workoutRow.title,
      start_time: workoutRow.start_time,
      end_time: workoutRow.end_time,
      notes: workoutRow.notes,
      calories: workoutRow.calories,
      avg_heart_rate: workoutRow.avg_heart_rate ?? null,
      max_heart_rate: workoutRow.max_heart_rate ?? null,
      min_heart_rate: workoutRow.min_heart_rate ?? null,
      exercises: []
    };
  }

  const weIds = exercisesRows.map(e => e.workout_exercise_id);
  const placeholders = weIds.map(() => '?').join(',');
  const warmupFilter = includeWarmup ? '' : 'AND COALESCE(is_warmup, 0) = 0';
  const allSetsRows = await db.getAllAsync<WorkoutSetRow & { workout_exercise_id: number }>(
    `SELECT id, workout_exercise_id, set_number, weight, reps, rpe, rest_seconds, work_seconds, speed, incline, side, variation, stance, start_heart_rate, end_heart_rate, avg_heart_rate, max_heart_rate, min_heart_rate, recovery_heart_rate_delta, is_completed, is_warmup 
     FROM workout_sets 
     WHERE workout_exercise_id IN (${placeholders}) AND is_completed = 1 ${warmupFilter}
     ORDER BY set_number ASC, id ASC`,
    weIds
  );

  const setsByWeId = new Map<number, WorkoutSetRow[]>();
  for (const s of allSetsRows) {
    if (!setsByWeId.has(s.workout_exercise_id)) {
      setsByWeId.set(s.workout_exercise_id, []);
    }
    setsByWeId.get(s.workout_exercise_id)!.push(s);
  }

  const exercisesData = exercisesRows
    .map(ex => {
      const setsRows = setsByWeId.get(ex.workout_exercise_id) || [];
      const sets = setsRows.map(s => ({
        ...s,
        is_completed: s.is_completed === 1 || s.is_completed === true,
        is_warmup: s.is_warmup === 1 || s.is_warmup === true
      }));
      return {
        workout_exercise_id: ex.workout_exercise_id,
        exercise_id: ex.exercise_id,
        exercise_name: ex.exercise_name,
        equipment: ex.equipment,
        muscle_group: ex.muscle_group,
        weight_step: ex.weight_step,
        notes: ex.notes,
        sets: sets
      };
    })
    .filter(ex => ex.sets.length > 0 || !!ex.notes);

  return {
    id: workoutRow.id,
    title: workoutRow.title,
    start_time: workoutRow.start_time,
    end_time: workoutRow.end_time,
    notes: workoutRow.notes,
    calories: workoutRow.calories,
    avg_heart_rate: workoutRow.avg_heart_rate ?? null,
    max_heart_rate: workoutRow.max_heart_rate ?? null,
    min_heart_rate: workoutRow.min_heart_rate ?? null,
    exercises: exercisesData
  };
};

export const updateWorkoutSet = async (
  setId: number,
  weight: number | null,
  reps: number | null,
  rpe: number | null,
  variation?: string | null,
  stance?: string | null,
  speed?: number | null,
  incline?: number | null,
  work_seconds?: number | null,
  is_warmup?: boolean
) => {
  const conn = getDB();
  const fields: string[] = ['weight = ?', 'reps = ?', 'rpe = ?'];
  const values: any[] = [weight, reps, rpe];

  if (variation !== undefined) {
    fields.push('variation = ?');
    values.push(variation);
  }
  if (stance !== undefined) {
    fields.push('stance = ?');
    values.push(stance);
  }
  if (speed !== undefined) {
    fields.push('speed = ?');
    values.push(speed);
  }
  if (incline !== undefined) {
    fields.push('incline = ?');
    values.push(incline);
  }
  if (work_seconds !== undefined) {
    fields.push('work_seconds = ?');
    values.push(work_seconds);
  }
  if (is_warmup !== undefined) {
    fields.push('is_warmup = ?');
    values.push(is_warmup ? 1 : 0);
  }

  values.push(setId);
  await conn.runAsync(`UPDATE workout_sets SET ${fields.join(', ')} WHERE id = ?`, values);
  invalidateExerciseDetailCache();
  triggerDebouncedDriveUpload('workout_set_update', 10000);
};

export const deleteWorkoutSet = async (setId: number) => {
  const conn = getDB();
  await conn.runAsync('DELETE FROM workout_sets WHERE id = ?', [setId]);
  invalidateExerciseDetailCache();
  triggerDebouncedDriveUpload('workout_set_delete', 10000);
};

export const updateWorkoutTitle = async (workoutId: number, title: string) => {
  const conn = getDB();
  await conn.runAsync('UPDATE workouts SET title = ? WHERE id = ?', [title, workoutId]);
  triggerDebouncedDriveUpload('workout_title_update', 10000);
};

export const updateWorkoutOverallNotes = async (workoutId: number, notes: string | null) => {
  const conn = getDB();
  await conn.runAsync('UPDATE workouts SET notes = ? WHERE id = ?', [notes, workoutId]);
  triggerDebouncedDriveUpload('workout_notes_update', 10000);
};

export const updateWorkoutExerciseNotes = async (weId: number, notes: string | null) => {
  const conn = getDB();
  await conn.runAsync('UPDATE workout_exercises SET notes = ? WHERE id = ?', [notes, weId]);
  triggerDebouncedDriveUpload('workout_exercise_notes_update', 10000);
};

export const getRecentWorkoutSummaryForAI = async (limit: number = 3): Promise<string> => {
  const conn = getDB();
  
  interface FlatRow {
    workout_id: number;
    workout_title: string;
    workout_start_time: string;
    workout_end_time: string | null;
    workout_notes: string | null;
    workout_exercise_id: number | null;
    exercise_notes: string | null;
    exercise_name: string | null;
    set_number: number | null;
    weight: number | null;
    reps: number | null;
    rpe: number | null;
    side: string | null;
    variation: string | null;
    stance: string | null;
    speed: number | null;
    incline: number | null;
    work_seconds: number | null;
  }

  const rows = await conn.getAllAsync<FlatRow>(`
    SELECT 
      w.id AS workout_id,
      w.title AS workout_title,
      w.start_time AS workout_start_time,
      w.end_time AS workout_end_time,
      w.notes AS workout_notes,
      we.id AS workout_exercise_id,
      we.notes AS exercise_notes,
      e.name AS exercise_name,
      ws.set_number,
      ws.weight,
      ws.reps,
      ws.rpe,
      ws.side,
      ws.variation,
      ws.stance,
      ws.speed,
      ws.incline,
      ws.work_seconds
    FROM (
      SELECT id, title, start_time, end_time, notes
      FROM workouts
      ORDER BY start_time DESC
      LIMIT ?
    ) w
    LEFT JOIN workout_exercises we ON we.workout_id = w.id
    LEFT JOIN exercises e ON we.exercise_id = e.id
    LEFT JOIN workout_sets ws ON ws.workout_exercise_id = we.id AND ws.is_completed = 1 AND COALESCE(ws.is_warmup, 0) = 0
    ORDER BY w.start_time DESC, we.sort_order ASC, ws.set_number ASC
  `, [limit]);

  if (rows.length === 0) {
    return "過去のワークアウト履歴はありません。";
  }

  interface SetData {
    set_number: number;
    weight: number | null;
    reps: number | null;
    rpe: number | null;
    side: string | null;
    variation: string | null;
    stance: string | null;
    speed: number | null;
    incline: number | null;
    work_seconds: number | null;
  }

  interface ExerciseData {
    workout_exercise_id: number;
    exercise_name: string;
    notes: string | null;
    sets: SetData[];
  }

  interface WorkoutData {
    id: number;
    title: string;
    start_time: string;
    end_time: string | null;
    notes: string | null;
    exercises: ExerciseData[];
  }

  const workoutsMap = new Map<number, WorkoutData>();
  const workoutOrder: number[] = [];

  for (const r of rows) {
    if (!workoutsMap.has(r.workout_id)) {
      workoutsMap.set(r.workout_id, {
        id: r.workout_id,
        title: r.workout_title,
        start_time: r.workout_start_time,
        end_time: r.workout_end_time,
        notes: r.workout_notes,
        exercises: []
      });
      workoutOrder.push(r.workout_id);
    }

    if (r.workout_exercise_id === null) {
      continue;
    }

    const workout = workoutsMap.get(r.workout_id)!;
    let exercise = workout.exercises.find(e => e.workout_exercise_id === r.workout_exercise_id);
    if (!exercise) {
      exercise = {
        workout_exercise_id: r.workout_exercise_id,
        exercise_name: r.exercise_name || '未定義の種目',
        notes: r.exercise_notes,
        sets: []
      };
      workout.exercises.push(exercise);
    }

    if (r.set_number === null) {
      continue;
    }

    exercise.sets.push({
      set_number: r.set_number,
      weight: r.weight,
      reps: r.reps,
      rpe: r.rpe,
      side: r.side,
      variation: r.variation,
      stance: r.stance,
      speed: r.speed,
      incline: r.incline,
      work_seconds: r.work_seconds
    });
  }

  let summary = "【重要指示: ワークアウトデータ参照ルール】\n以下の履歴データにはユーザーの実際のトレーニング記録が含まれています。\n質問された種目（例: ベンチプレス等）のデータが存在する場合、絶対に「データがない」「記録が見つからない」と回答しないでください。\n記録されている日付・重量(kg/lbs)・回数・セット数・RPEを具体的に引用して回答してください。\n";
  for (const wid of workoutOrder) {
    const w = workoutsMap.get(wid)!;
    const dateStr = w.start_time.split('T')[0];
    const duration = w.end_time 
      ? `${Math.round((new Date(w.end_time).getTime() - new Date(w.start_time).getTime()) / 60000)}分`
      : '時間未記録';
    
    summary += `\n■ 日時: ${dateStr} (${duration}) | タイトル: ${w.title}\n`;
    if (w.notes) {
      summary += `   全体メモ: "${w.notes}"\n`;
    }

    for (const ex of w.exercises) {
      const translatedName = translateExercise(ex.exercise_name);
      const nameStr = translatedName !== ex.exercise_name 
        ? `${translatedName} (${ex.exercise_name})` 
        : translatedName;
      summary += `   - ${nameStr}`;
      if (ex.notes) summary += ` (種目メモ: "${ex.notes}")`;
      summary += `: `;

      if (ex.sets.length === 0) {
        summary += "セット記録なし\n";
        continue;
      }

      if (isTreadmillExercise(ex.exercise_name)) {
        const treadmillSummaries = ex.sets.map(s => {
          let desc = '';
          if (s.speed != null) desc += `${s.speed}km/h`;
          if (s.incline != null) desc += `${desc ? ' ' : ''}(傾斜${s.incline}%)`;
          if (s.work_seconds != null) {
            const m = Math.floor(s.work_seconds / 60);
            const sec = s.work_seconds % 60;
            const timeStr = `${m}:${sec.toString().padStart(2, '0')}`;
            desc += `${desc ? ' × ' : ''}${timeStr}`;
          }
          return desc || '-';
        });
        summary += treadmillSummaries.join(', ') + '\n';
        continue;
      }

      interface SetGroup {
        weight: number;
        reps: number;
        rpe: number | null;
        side: string | null;
        variation: string | null;
        stance: string | null;
        count: number;
      }

      const groups: SetGroup[] = [];
      for (const s of ex.sets) {
        const weight = s.weight ?? 0;
        const reps = s.reps ?? 0;
        const rpe = s.rpe;
        const side = s.side;
        const variation = s.variation;
        const stance = s.stance || null;

        const lastGroup = groups[groups.length - 1];
        if (
          lastGroup &&
          lastGroup.weight === weight &&
          lastGroup.reps === reps &&
          lastGroup.rpe === rpe &&
          lastGroup.side === side &&
          lastGroup.variation === variation &&
          lastGroup.stance === stance
        ) {
          lastGroup.count += 1;
        } else {
          groups.push({
            weight,
            reps,
            rpe,
            side,
            variation,
            stance,
            count: 1
          });
        }
      }

      const setSummaries = groups.map(g => {
        let sDesc = `${g.weight}kg x ${g.reps}回`;
        if (g.count > 1) {
          sDesc += ` (${g.count}セット)`;
        }
        if (g.side) sDesc = `[${g.side === 'L' ? '左' : '右'}] ` + sDesc;
        if (g.variation) sDesc += ` (${g.variation})`;
        if (g.stance) sDesc += ` (スタンス: ${g.stance})`;
        if (g.rpe) sDesc += ` (RPE: ${g.rpe})`;
        return sDesc;
      });

      summary += setSummaries.join(', ') + '\n';
    }
  }

  return summary;
};

export const getWorkoutsWithStats = async (): Promise<WorkoutWithStats[]> => {
  const conn = getDB();
  const rows = await conn.getAllAsync<WorkoutWithStats>(`
    SELECT w.*, 
           (SELECT COUNT(*) FROM workout_exercises WHERE workout_id = w.id) as exercise_count,
           (SELECT COUNT(*) FROM workout_sets ws JOIN workout_exercises we ON ws.workout_exercise_id = we.id WHERE we.workout_id = w.id AND ws.is_completed = 1 AND COALESCE(ws.is_warmup, 0) = 0) as total_sets,
           (SELECT SUM(weight * reps) FROM workout_sets ws JOIN workout_exercises we ON ws.workout_exercise_id = we.id WHERE we.workout_id = w.id AND ws.is_completed = 1 AND COALESCE(ws.is_warmup, 0) = 0) as volume
    FROM workouts w 
    ORDER BY start_time DESC
  `);
  return rows.map(row => ({
    ...row,
    volume: row.volume != null ? roundVolume(row.volume) : row.volume,
  }));
};

export interface LastWorkoutSummary {
  workoutId: number;
  title: string;
  dateStr: string;
  totalSets: number;
  muscleVolumes: { muscle: string; volumeKg: number }[];
  debugInfo?: string;
}

export const getLastWorkoutSummary = async (): Promise<LastWorkoutSummary | null> => {
  try {
    const promise = getDBPromise();
    if (promise) {
      await promise;
    }

    return await withDBQueue(async (conn) => {
      // デバッグ情報収集
      let debugMsg = '';
      try {
        const totalWorkoutsCount = await conn.getFirstAsync<{ count: number }>('SELECT COUNT(*) as count FROM workouts');
        const totalSetsCount = await conn.getFirstAsync<{ count: number }>('SELECT COUNT(*) as count FROM workout_sets');
        const recentWorkouts = await conn.getAllAsync<{ id: number; title: string; start_time: string }>(
          'SELECT id, title, start_time FROM workouts ORDER BY id DESC LIMIT 2'
        );
        debugMsg = `WCount:${totalWorkoutsCount?.count ?? 0}|SCount:${totalSetsCount?.count ?? 0}|List:${JSON.stringify(recentWorkouts)}`;
        console.log('[DEBUG_SUMMARY]', debugMsg);
      } catch (dErr: any) {
        debugMsg = `DebugErr:${dErr?.message || String(dErr)}`;
      }

      // セット記録が存在する最新のワークアウトを取得
      const lastWorkoutWithSets = await conn.getFirstAsync<{ id: number; title: string; start_time: string }>(`
        SELECT DISTINCT w.id, w.title, w.start_time 
        FROM workouts w
        JOIN workout_exercises we ON we.workout_id = w.id
        JOIN workout_sets ws ON ws.workout_exercise_id = we.id
        WHERE ws.is_completed = 1 AND COALESCE(ws.is_warmup, 0) = 0
        ORDER BY w.id DESC LIMIT 1
      `);

      // フォールバック: 最新のワークアウト
      const targetWorkout = lastWorkoutWithSets || await conn.getFirstAsync<{ id: number; title: string; start_time: string }>(`
        SELECT id, title, start_time FROM workouts ORDER BY id DESC LIMIT 1
      `);

      if (!targetWorkout) {
        return {
          workoutId: 0,
          title: 'なし',
          dateStr: '',
          totalSets: 0,
          muscleVolumes: [],
          debugInfo: `[NoTarget] ${debugMsg}`,
        };
      }

      const sets = await conn.getAllAsync<{ muscle_group: string | null; weight: number | null; reps: number | null }>(`
        SELECT e.muscle_group, ws.weight, ws.reps
        FROM workout_exercises we
        JOIN exercises e ON we.exercise_id = e.id
        JOIN workout_sets ws ON ws.workout_exercise_id = we.id
        WHERE we.workout_id = ? AND ws.is_completed = 1 AND COALESCE(ws.is_warmup, 0) = 0
      `, [targetWorkout.id]);

      const muscleMap: { [key: string]: number } = {};
      let totalSets = 0;

      for (const s of sets) {
        totalSets++;
        const muscle = s.muscle_group || 'その他';
        const vol = (s.weight || 0) * (s.reps || 0);
        muscleMap[muscle] = (muscleMap[muscle] || 0) + vol;
      }

      const muscleVolumes = Object.keys(muscleMap).map(m => ({
        muscle: m,
        volumeKg: Math.round(muscleMap[m]),
      })).sort((a, b) => b.volumeKg - a.volumeKg);

      // 日付フォーマットの安全な変換 (年なし MM/DD 形式)
      let dateStr = targetWorkout.start_time;
      if (targetWorkout.start_time) {
        const parts = targetWorkout.start_time.split('T')[0].split('-');
        if (parts.length === 3) {
          dateStr = `${parts[1]}/${parts[2]}`;
        } else {
          const dateObj = new Date(targetWorkout.start_time);
          if (!isNaN(dateObj.getTime())) {
            const m = String(dateObj.getMonth() + 1).padStart(2, '0');
            const d = String(dateObj.getDate()).padStart(2, '0');
            dateStr = `${m}/${d}`;
          }
        }
      }

      return {
        workoutId: targetWorkout.id,
        title: targetWorkout.title,
        dateStr,
        totalSets,
        muscleVolumes,
        debugInfo: `[Target:${targetWorkout.id}] Sets:${sets.length} | ${debugMsg}`,
      };
    });
  } catch (err: any) {
    console.error('Failed to get last workout summary:', err);
    return {
      workoutId: 0,
      title: 'エラー',
      dateStr: '',
      totalSets: 0,
      muscleVolumes: [],
      debugInfo: `[CatchErr] ${err?.message || String(err)}`,
    };
  }
};

export { WorkoutPRStat } from '../../utils/workoutStats';

export const getWorkoutPRStatsMap = async (): Promise<Record<number, WorkoutPRStat>> => {
  try {
    const conn = getDB();
    const rows = await conn.getAllAsync<RawWorkoutSetRow>(`
      SELECT we.workout_id, we.exercise_id, ws.weight, ws.reps
      FROM workout_exercises we
      JOIN workout_sets ws ON ws.workout_exercise_id = we.id
      WHERE ws.is_completed = 1 AND COALESCE(ws.is_warmup, 0) = 0 AND ((ws.reps IS NOT NULL AND ws.reps > 0) OR (ws.weight IS NOT NULL AND ws.weight > 0))
      ORDER BY we.workout_id, we.exercise_id
    `);

    return calculateWorkoutPRStats(rows);
  } catch (e) {
    console.warn('Failed to calculate Workout PR Stats Map:', e);
    return {};
  }
};

/**
 * 指定されたマイルーティンについて、前回の実施ワークアウト記録を取得する。
 * 1) routine_id 一致で直近の完了ワークアウトを検索
 * 2) 過去履歴互換のため、見つからない場合は routine_id IS NULL かつ title 一致でフォールバック検索
 */
export const getPreviousRoutineWorkout = async (
  routineId: number,
  routineTitle: string
): Promise<PreviousRoutineWorkout | null> => {
  try {
    const conn = getDB();
    let matchedBy: 'routine_id' | 'title' = 'routine_id';

    let targetWorkout = await conn.getFirstAsync<{
      id: number;
      title: string;
      start_time: string;
      end_time: string | null;
      notes: string | null;
    }>(`
      SELECT w.id, w.title, w.start_time, w.end_time, w.notes
      FROM workouts w
      WHERE w.routine_id = ?
        AND EXISTS (
          SELECT 1
          FROM workout_exercises we
          JOIN workout_sets ws ON ws.workout_exercise_id = we.id
          WHERE we.workout_id = w.id
            AND ws.is_completed = 1
            AND COALESCE(ws.is_warmup, 0) = 0
        )
      ORDER BY w.start_time DESC, w.id DESC
      LIMIT 1
    `, [routineId]);

    if (!targetWorkout && routineTitle && routineTitle.trim().length > 0) {
      matchedBy = 'title';
      targetWorkout = await conn.getFirstAsync<{
        id: number;
        title: string;
        start_time: string;
        end_time: string | null;
        notes: string | null;
      }>(`
        SELECT w.id, w.title, w.start_time, w.end_time, w.notes
        FROM workouts w
        WHERE w.routine_id IS NULL
          AND w.title = ?
          AND EXISTS (
            SELECT 1
            FROM workout_exercises we
            JOIN workout_sets ws ON ws.workout_exercise_id = we.id
            WHERE we.workout_id = w.id
              AND ws.is_completed = 1
              AND COALESCE(ws.is_warmup, 0) = 0
          )
        ORDER BY w.start_time DESC, w.id DESC
        LIMIT 1
      `, [routineTitle.trim()]);
    }

    if (!targetWorkout) return null;

    const exerciseRows = await conn.getAllAsync<{
      workout_exercise_id: number;
      exercise_id: number;
      exercise_name: string;
      equipment: string | null;
      muscle_group: string | null;
      notes: string | null;
    }>(`
      SELECT we.id as workout_exercise_id, we.exercise_id, e.name as exercise_name, e.equipment, e.muscle_group, we.notes
      FROM workout_exercises we
      JOIN exercises e ON we.exercise_id = e.id
      WHERE we.workout_id = ?
      ORDER BY we.sort_order ASC, we.id ASC
    `, [targetWorkout.id]);

    if (exerciseRows.length === 0) return null;

    const weIds = exerciseRows.map(e => e.workout_exercise_id);
    const placeholders = weIds.map(() => '?').join(',');
    const setRows = await conn.getAllAsync<{
      workout_exercise_id: number;
      set_number: number;
      weight: number | null;
      reps: number | null;
      rpe: number | null;
      speed: number | null;
      incline: number | null;
      work_seconds: number | null;
      stance: string | null;
      variation: string | null;
      side: string | null;
    }>(`
      SELECT workout_exercise_id, set_number, weight, reps, rpe, speed, incline, work_seconds, stance, variation, side
      FROM workout_sets
      WHERE workout_exercise_id IN (${placeholders})
        AND is_completed = 1
        AND COALESCE(is_warmup, 0) = 0
      ORDER BY set_number ASC, id ASC
    `, weIds);

    const setsByWeId = new Map<number, typeof setRows>();
    for (const s of setRows) {
      const list = setsByWeId.get(s.workout_exercise_id) || [];
      list.push(s);
      setsByWeId.set(s.workout_exercise_id, list);
    }

    const exercises: PreviousRoutineExercise[] = exerciseRows
      .map((ex) => {
        const sets = (setsByWeId.get(ex.workout_exercise_id) || []).map((s) => ({
          setNumber: s.set_number,
          weight: s.weight ?? null,
          reps: s.reps ?? null,
          rpe: s.rpe ?? null,
          speed: s.speed ?? null,
          incline: s.incline ?? null,
          workSeconds: s.work_seconds ?? null,
          stance: s.stance ?? null,
          variation: s.variation ?? null,
          side: s.side ?? null,
        }));
        return {
          workoutExerciseId: ex.workout_exercise_id,
          exerciseId: ex.exercise_id,
          exerciseName: ex.exercise_name,
          equipment: ex.equipment ?? undefined,
          muscleGroup: ex.muscle_group ?? undefined,
          notes: ex.notes ?? null,
          sets,
        };
      })
      .filter((ex) => ex.sets.length > 0);

    if (exercises.length === 0) return null;

    let durationMinutes: number | null = null;
    if (targetWorkout.start_time && targetWorkout.end_time) {
      const sMs = new Date(targetWorkout.start_time).getTime();
      const eMs = new Date(targetWorkout.end_time).getTime();
      if (!isNaN(sMs) && !isNaN(eMs) && eMs > sMs) {
        durationMinutes = Math.max(1, Math.round((eMs - sMs) / 60000));
      }
    }

    return {
      workoutId: targetWorkout.id,
      title: targetWorkout.title,
      startTime: targetWorkout.start_time,
      endTime: targetWorkout.end_time,
      durationMinutes,
      notes: targetWorkout.notes,
      matchedBy,
      exercises,
    };
  } catch (e) {
    console.warn('Failed to fetch previous routine workout:', e);
    return null;
  }
};



