import { getDB } from '../connection';
import { RoutineExercise } from '../types';
import { triggerDebouncedDriveUpload } from '../../services/googleDrive/driveSyncTrigger';

export const getRoutines = async () => {
  const conn = getDB();
  const routines = await conn.getAllAsync<{ id: number; title: string; description: string; sort_order: number }>(
    'SELECT id, title, description, sort_order FROM routines ORDER BY sort_order ASC, id ASC'
  );

  if (routines.length === 0) return [];

  const rxRows = await conn.getAllAsync<{
    routine_id: number;
    routine_exercise_id: number;
    exercise_id: number;
    exercise_name: string;
    is_unilateral: number;
    equipment: string;
    muscle_group: string;
    default_variation: string | null;
    default_stance: string | null;
    weight_step: number;
    rest_seconds: number | null;
    warmup_threshold_percent: number | null;
    weight_mode: string | null;
  }>(`
    SELECT re.routine_id, re.id as routine_exercise_id, re.exercise_id, e.name as exercise_name,
           e.is_unilateral, e.equipment, e.muscle_group, e.default_variation, e.default_stance, e.weight_step, e.rest_seconds, e.warmup_threshold_percent,
           re.weight_mode
    FROM routine_exercises re
    JOIN exercises e ON re.exercise_id = e.id
    ORDER BY re.sort_order ASC, re.id ASC
  `);

  const rxIds = rxRows.map(rx => rx.routine_exercise_id);
  let setRows: {
    routine_exercise_id: number;
    set_number: number;
    reps: number | null;
    weight: number | null;
    weight_percent: number | null;
    rpe: number | null;
    is_warmup: number | null;
    speed: number | null;
    incline: number | null;
    side: string | null;
    variation: string | null;
    stance: string | null;
  }[] = [];

  if (rxIds.length > 0) {
    const placeholders = rxIds.map(() => '?').join(',');
    setRows = await conn.getAllAsync<typeof setRows[0]>(`
      SELECT routine_exercise_id, set_number, reps, weight, weight_percent, rpe, is_warmup, speed, incline, side, variation, stance
      FROM routine_sets
      WHERE routine_exercise_id IN (${placeholders})
      ORDER BY set_number ASC
    `, ...rxIds);
  }

  // Map sets to routine_exercise_id
  const setsByRxId = new Map<number, typeof setRows>();
  for (const s of setRows) {
    if (!setsByRxId.has(s.routine_exercise_id)) {
      setsByRxId.set(s.routine_exercise_id, []);
    }
    setsByRxId.get(s.routine_exercise_id)!.push(s);
  }

  // Map exercises to routine_id
  const rxByRoutineId = new Map<number, RoutineExercise[]>();
  for (const rx of rxRows) {
    if (!rxByRoutineId.has(rx.routine_id)) {
      rxByRoutineId.set(rx.routine_id, []);
    }
    const sets = (setsByRxId.get(rx.routine_exercise_id) || []).map(s => ({
      set_number: s.set_number,
      reps: s.reps,
      weight: s.weight,
      weight_percent: s.weight_percent ?? null,
      rpe: s.rpe,
      is_warmup: Boolean(s.is_warmup),
      speed: s.speed ?? null,
      incline: s.incline ?? null,
      side: s.side || null,
      variation: s.variation || null,
      stance: s.stance || null
    }));
    rxByRoutineId.get(rx.routine_id)!.push({
      id: rx.exercise_id,
      name: rx.exercise_name,
      is_unilateral: rx.is_unilateral,
      equipment: rx.equipment,
      muscle_group: rx.muscle_group,
      default_variation: rx.default_variation,
      default_stance: rx.default_stance,
      weight_step: rx.weight_step,
      rest_seconds: rx.rest_seconds,
      warmup_threshold_percent: rx.warmup_threshold_percent,
      weight_mode: rx.weight_mode === 'percent' ? 'percent' : 'weight',
      sets
    });
  }

  return routines.map(r => ({
    ...r,
    exercises: rxByRoutineId.get(r.id) || []
  }));
};

export const addRoutine = async (title: string, description: string, exercises: RoutineExercise[]) => {
  const conn = getDB();
  
  await conn.withTransactionAsync(async () => {
    const res = await conn.runAsync('INSERT INTO routines (title, description) VALUES (?, ?)', [title, description]);
    const routineId = res.lastInsertRowId;
    
    let order = 0;
    for (const ex of exercises) {
      const weightMode = ex.weight_mode === 'percent' ? 'percent' : 'weight';
      const rxRes = await conn.runAsync(
        'INSERT INTO routine_exercises (routine_id, exercise_id, sort_order, weight_mode) VALUES (?, ?, ?, ?)', 
        [routineId, ex.id, order++, weightMode]
      );
      const routineExerciseId = rxRes.lastInsertRowId;
      
      for (const s of ex.sets) {
        await conn.runAsync(
          'INSERT INTO routine_sets (routine_exercise_id, set_number, reps, weight, weight_percent, rpe, is_warmup, speed, incline, side, variation, stance) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [routineExerciseId, s.set_number, s.reps, s.weight, s.weight_percent ?? null, s.rpe, s.is_warmup ? 1 : 0, s.speed || null, s.incline || null, s.side || null, s.variation || null, s.stance || null]
        );
      }
    }
  });
  triggerDebouncedDriveUpload('routine_add', 10000);
};

export const updateRoutine = async (id: number, title: string, description: string, exercises: RoutineExercise[]) => {
  const conn = getDB();
  
  await conn.withTransactionAsync(async () => {
    await conn.runAsync('UPDATE routines SET title = ?, description = ? WHERE id = ?', [title, description, id]);
    await conn.runAsync('DELETE FROM routine_exercises WHERE routine_id = ?', [id]);
    
    let order = 0;
    for (const ex of exercises) {
      const weightMode = ex.weight_mode === 'percent' ? 'percent' : 'weight';
      const rxRes = await conn.runAsync(
        'INSERT INTO routine_exercises (routine_id, exercise_id, sort_order, weight_mode) VALUES (?, ?, ?, ?)', 
        [id, ex.id, order++, weightMode]
      );
      const routineExerciseId = rxRes.lastInsertRowId;
      
      for (const s of ex.sets) {
        await conn.runAsync(
          'INSERT INTO routine_sets (routine_exercise_id, set_number, reps, weight, weight_percent, rpe, is_warmup, speed, incline, side, variation, stance) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [routineExerciseId, s.set_number, s.reps, s.weight, s.weight_percent ?? null, s.rpe, s.is_warmup ? 1 : 0, s.speed || null, s.incline || null, s.side || null, s.variation || null, s.stance || null]
        );
      }
    }
  });
  triggerDebouncedDriveUpload('routine_update', 10000);
};

export const deleteRoutine = async (id: number) => {
  const conn = getDB();
  await conn.runAsync('DELETE FROM routines WHERE id = ?', [id]);
  triggerDebouncedDriveUpload('routine_delete', 10000);
};

export const updateRoutineOrders = async (orders: { id: number, sort_order: number }[]) => {
  const conn = getDB();
  await conn.withTransactionAsync(async () => {
    for (const item of orders) {
      await conn.runAsync('UPDATE routines SET sort_order = ? WHERE id = ?', [item.sort_order, item.id]);
    }
  });
  triggerDebouncedDriveUpload('routine_reorder', 10000);
};
