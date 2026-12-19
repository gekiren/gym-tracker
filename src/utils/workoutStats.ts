export interface WorkoutExercise {
  id: string;
  exercise_id?: number;
  name: string;
  notes?: string;
  equipment?: string;
  muscle_group?: string;
  default_stance?: string | null;
  default_variation?: string | null;
  sets: {
    id: string;
    weight: number | null;
    reps: number | null;
    is_completed: boolean;
    work_seconds?: number | null;
    rest_seconds?: number | null;
    side?: string | null;
    stance?: string | null;
    variation?: string | null;
    rpe?: number | null;
    is_warmup?: boolean | number;
  }[];
}

export interface PastSet {
  exercise_id: number;
  weight: number | null;
  reps: number | null;
  workout_id: number;
}

export interface DBWorkout {
  id?: number;
  start_time: string;
}

export interface RawWorkoutSetRow {
  workout_id: number;
  exercise_id: number;
  weight: number | null;
  reps: number | null;
  is_warmup?: number | boolean;
}

export interface WorkoutPRStat {
  workoutId: number;
  actualVolume: number;
  prTargetVolume: number;
  prRatio: number; // e.g. 93.7 (%)
  exercisePRDetails?: {
    exerciseId: number;
    ratio: number;
    isBodyweight: boolean;
    currentValue: number;
    maxValue: number;
  }[];
}

export interface AchievementItem {
  name: string;
  oldVal: number;
  newVal: number;
}

/**
 * ボリューム値の浮動小数点誤差を除去し、小数第2位で丸める
 */
export const roundVolume = (value: number): number => {
  if (!Number.isFinite(value)) return 0;
  const rounded = Math.round((value + Math.sign(value) * Number.EPSILON) * 100) / 100;
  return rounded === 0 ? 0 : rounded;
};

/**
 * ボリューム値を丸めた上で3桁区切り文字列にフォーマットする
 */
export const formatVolume = (value: number): string => {
  const rounded = roundVolume(value);
  const [intPart, decPart] = String(rounded).split('.');
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return decPart !== undefined ? `${grouped}.${decPart}` : grouped;
};

/**
 * 1RMの計算（丸めあり）
 */
export const calculateRM = (weight: number | null, reps: number | null): number | null => {
  if (weight === null || reps === null || reps < 1) return null;
  if (reps === 1) return weight;
  return Math.round(weight * (1 + (reps / 30)));
};

/**
 * 推定1RMの計算（丸めなし・実効1RM算出用）
 */
export const calculateRawRM = (weight: number | null, reps: number | null): number | null => {
  if (weight === null || reps === null || weight <= 0 || reps < 1) return null;
  if (reps === 1) return weight;
  return weight * (1 + reps / 30);
};

export interface Effective1RMSetInput {
  weight: number | null | undefined;
  reps: number | null | undefined;
  is_warmup?: boolean | number;
}

/**
 * 負荷1RMのセット数（effectiveSets）係数テーブル
 * 3セット（例: 10回×3セット）をピーク（1.08）とし、6セット（例: 5回×6セット）は1.03、7以上は1.02固定。
 * テーブル間の小数値は線形補間する。
 */
export const LOAD_1RM_SET_COEFFICIENTS: ReadonlyArray<{ sets: number; coeff: number }> = [
  { sets: 1, coeff: 1.00 },
  { sets: 2, coeff: 1.05 },
  { sets: 3, coeff: 1.08 },
  { sets: 4, coeff: 1.07 },
  { sets: 5, coeff: 1.05 },
  { sets: 6, coeff: 1.03 },
  { sets: 7, coeff: 1.02 },
];

export const getLoad1RMSetCoefficient = (effectiveSets: number): number => {
  if (!Number.isFinite(effectiveSets) || effectiveSets <= 1) return 1.00;
  const last = LOAD_1RM_SET_COEFFICIENTS[LOAD_1RM_SET_COEFFICIENTS.length - 1];
  if (effectiveSets >= last.sets) return last.coeff;

  for (let i = 0; i < LOAD_1RM_SET_COEFFICIENTS.length - 1; i++) {
    const low = LOAD_1RM_SET_COEFFICIENTS[i];
    const high = LOAD_1RM_SET_COEFFICIENTS[i + 1];
    if (effectiveSets >= low.sets && effectiveSets <= high.sets) {
      const ratio = (effectiveSets - low.sets) / (high.sets - low.sets);
      return low.coeff + (high.coeff - low.coeff) * ratio;
    }
  }
  return last.coeff;
};

/**
 * 負荷1RM（セット数係数テーブル・線形補間モデル）の計算
 * - effectiveSets = max(1, sum(w_i * r_i) / max(w_i * r_i))
 * - 負荷1RM = max(e1RM_i) * getLoad1RMSetCoefficient(effectiveSets)
 * - ウォームアップセット（is_warmup）および weight <= 0 / reps <= 0 のセットは除外
 * - 1セットのみの場合は係数 1.00 となり通常の推定1RMと一致
 * - 小数第1位で四捨五入
 */
export const calculateEffective1RM = (
  sets: ReadonlyArray<Effective1RMSetInput>
): number | null => {
  let maxE1RM = 0;
  let totalVolume = 0;
  let maxSetVolume = 0;
  let validCount = 0;

  for (const s of sets) {
    if (s.is_warmup) continue;
    const w = s.weight ?? 0;
    const r = s.reps ?? 0;
    if (!Number.isFinite(w) || !Number.isFinite(r) || w <= 0 || r <= 0) continue;

    const e1rm = r === 1 ? w : w * (1 + r / 30);
    const setVol = w * r;

    if (e1rm > maxE1RM) maxE1RM = e1rm;
    if (setVol > maxSetVolume) maxSetVolume = setVol;
    totalVolume += setVol;
    validCount++;
  }

  if (validCount === 0 || maxE1RM <= 0 || maxSetVolume <= 0) return null;

  const effectiveSets = Math.max(1, totalVolume / maxSetVolume);
  const coeff = getLoad1RMSetCoefficient(effectiveSets);
  const effective1RM = maxE1RM * coeff;
  return Math.round(effective1RM * 10) / 10;
};

/**
 * 消費カロリーの計算
 */
export const computeCalories = (
  exercises: WorkoutExercise[],
  bodyWeight: number,
  weightUnit: string
): number => {
  let totalWorkSecs = 0;
  let totalRestSecs = 0;
  exercises.forEach(ex => {
    ex.sets.forEach(s => {
      if (s.is_completed && !s.is_warmup) {
        totalWorkSecs += s.work_seconds || 0;
        totalRestSecs += s.rest_seconds || 0;
      }
    });
  });

  const bw = bodyWeight || 70;
  const bwKg = weightUnit === 'lbs' ? bw * 0.453592 : bw;
  const cal = ((totalWorkSecs / 3600) * 6.0 * bwKg) + ((totalRestSecs / 3600) * 1.5 * bwKg);
  return Math.round(cal);
};

/**
 * アチーブメント (1RM & Volume更新) の算出
 */
export const computeAchievements = (
  exercises: WorkoutExercise[],
  pastSets: PastSet[],
  bodyWeight: number
): { updated1RMs: AchievementItem[]; updatedVolumes: AchievementItem[] } => {
  const updated1RMs: AchievementItem[] = [];
  const updatedVolumes: AchievementItem[] = [];

  exercises.forEach(ex => {
    const completedSets = ex.sets.filter(s => s.is_completed && !s.is_warmup);
    if (completedSets.length === 0) return;

    // 現在の最大1RM
    let currentMax1RM = 0;
    completedSets.forEach(s => {
      const w = s.weight ?? 0;
      const r = s.reps ?? 0;
      if (r > 0) {
        const rm = r === 1 ? w : Math.round(w * (1 + r / 30));
        if (rm > currentMax1RM) currentMax1RM = rm;
      }
    });

    // 現在のボリューム
    const exBw = (ex.equipment === '自重' && bodyWeight) ? bodyWeight : 0;
    const currentVolume = roundVolume(
      completedSets.reduce((sum, s) => sum + ((s.weight ?? 0) + exBw) * (s.reps ?? 0), 0)
    );

    // 過去の該当エクササイズのセットデータ
    const exercisePastSets = pastSets.filter(s => s.exercise_id === ex.exercise_id);

    if (exercisePastSets.length > 0) {
      // 過去の最大1RM
      let pastMax1RM = 0;
      exercisePastSets.forEach(s => {
        const w = s.weight ?? 0;
        const r = s.reps ?? 0;
        if (r > 0) {
          const rm = r === 1 ? w : Math.round(w * (1 + r / 30));
          if (rm > pastMax1RM) pastMax1RM = rm;
        }
      });

      if (currentMax1RM > pastMax1RM) {
        updated1RMs.push({ name: ex.name, oldVal: pastMax1RM, newVal: currentMax1RM });
      }

      // 過去の最大ボリューム
      const volumeMap: Record<number, number> = {};
      exercisePastSets.forEach(s => {
        const setVol = ((s.weight ?? 0) + exBw) * (s.reps ?? 0);
        volumeMap[s.workout_id] = (volumeMap[s.workout_id] || 0) + setVol;
      });
      const pastMaxVolume = roundVolume(Math.max(...Object.values(volumeMap), 0));

      if (currentVolume > pastMaxVolume) {
        updatedVolumes.push({ name: ex.name, oldVal: pastMaxVolume, newVal: currentVolume });
      }
    }
  });

  return { updated1RMs, updatedVolumes };
};

/**
 * 継続日数・継続週数（Streak）の算出
 */
/**
 * Hermes 互換の安全な Date パース関数
 */
const parseDateSafe = (dateOrStr: Date | string | null | undefined): Date => {
  if (!dateOrStr) return new Date();
  if (dateOrStr instanceof Date) return isNaN(dateOrStr.getTime()) ? new Date() : dateOrStr;

  const str = String(dateOrStr).trim();

  // YYYY-MM-DD 形式
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    const [y, m, d] = str.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  // YYYY/MM/DD 形式
  if (/^\d{4}\/\d{2}\/\d{2}$/.test(str)) {
    const [y, m, d] = str.split('/').map(Number);
    return new Date(y, m - 1, d);
  }

  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    return parsed;
  }

  // フォールバック: ISO文字列から数値抽出
  const match = str.match(/^(\d{4})[-/](\d{2})[-/](\d{2})(?:[T ](\d{2}):(\d{2}):(\d{2}))?/);
  if (match) {
    const [, y, m, d, hh, mm, ss] = match;
    return new Date(
      Number(y),
      Number(m) - 1,
      Number(d),
      hh ? Number(hh) : 0,
      mm ? Number(mm) : 0,
      ss ? Number(ss) : 0
    );
  }

  return new Date();
};

const getLocalDateStringSafe = (dateOrStr: Date | string | null | undefined): string => {
  const d = parseDateSafe(dateOrStr);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const date = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${date}`;
};

/**
 * 継続日数・継続週数（Streak）の算出
 */
export const computeStreaks = (
  dbWorkouts: DBWorkout[]
): { streakDays: number; streakWeeks: number } => {
  try {
    const localDates = new Set<string>();
    const todayStr = getLocalDateStringSafe(new Date());
    localDates.add(todayStr);

    if (Array.isArray(dbWorkouts)) {
      dbWorkouts.forEach(w => {
        if (w && w.start_time) {
          localDates.add(getLocalDateStringSafe(w.start_time));
        }
      });
    }

    const sortedDatesStr = Array.from(localDates).sort((a, b) => b.localeCompare(a));

    // 1) Streak Days
    let streakDays = 1;
    let currentDate = parseDateSafe(todayStr);
    while (true) {
      const yesterday = new Date(currentDate);
      yesterday.setDate(yesterday.getDate() - 1);
      const yesterdayStr = getLocalDateStringSafe(yesterday);
      if (localDates.has(yesterdayStr)) {
        streakDays++;
        currentDate = yesterday;
      } else {
        break;
      }
    }

    // 2) Streak Weeks
    const datesParsed = sortedDatesStr
      .map(dStr => parseDateSafe(dStr))
      .filter(d => !isNaN(d.getTime()))
      .sort((a, b) => b.getTime() - a.getTime());

    if (datesParsed.length === 0) {
      return { streakDays: 1, streakWeeks: 1 };
    }

    let continuousEarliestDate = datesParsed[0];
    for (let i = 1; i < datesParsed.length; i++) {
      const prevDate = datesParsed[i - 1];
      const currDate = datesParsed[i];
      const diffTime = prevDate.getTime() - currDate.getTime();
      const diffDays = diffTime / (1000 * 60 * 60 * 24);
      if (diffDays <= 7) {
        continuousEarliestDate = currDate;
      } else {
        break;
      }
    }
    const totalSpanTime = datesParsed[0].getTime() - continuousEarliestDate.getTime();
    const totalSpanDays = Math.round(totalSpanTime / (1000 * 60 * 60 * 24));
    const streakWeeks = Math.max(1, Math.floor(totalSpanDays / 7) + 1);

    return { streakDays, streakWeeks };
  } catch (e) {
    console.warn('Failed to compute streaks safely', e);
    return { streakDays: 1, streakWeeks: 1 };
  }
};

/**
 * 過去1週間（含む今日）のワークアウト実施日数（ユニークな日数）を算出
 */
export const computeWeeklyWorkoutCount = (
  dbWorkouts: DBWorkout[],
  currentWorkoutStartTime: string
): number => {
  try {
    const currentLocalDateStr = getLocalDateStringSafe(currentWorkoutStartTime);
    const baseDate = parseDateSafe(currentLocalDateStr);

    // 今日からさかのぼって6日前まで（合計7日間）のローカル日付のセットを作成
    const last7DaysSet = new Set<string>();
    for (let i = 0; i < 7; i++) {
      const d = new Date(baseDate);
      d.setDate(baseDate.getDate() - i);
      last7DaysSet.add(getLocalDateStringSafe(d));
    }

    const workedOutDates = new Set<string>();
    // 今回完了したワークアウトも含めてカウント
    const allWorkouts = [
      { start_time: currentWorkoutStartTime },
      ...(Array.isArray(dbWorkouts) ? dbWorkouts : [])
    ];

    allWorkouts.forEach(w => {
      if (w && w.start_time) {
        const wDateStr = getLocalDateStringSafe(w.start_time);
        if (last7DaysSet.has(wDateStr)) {
          workedOutDates.add(wDateStr);
        }
      }
    });

    return workedOutDates.size;
  } catch (e) {
    console.warn('Failed to compute weekly workout count safely', e);
    return 1;
  }
};

/**
 * ワークアウトPR比率の算出
 * 種目ごとに種目内の最大PR比（ウェイト種目: 推定1RM比、自重種目: 最大回数比）を計算し、
 * ワークアウト内の全種目の平均比率としてワークアウトPR比を算出する。
 */
export const calculateWorkoutPRStats = (
  rows: RawWorkoutSetRow[]
): Record<number, WorkoutPRStat> => {
  if (!rows || rows.length === 0) return {};

  const workingRows = rows.filter(r => !r.is_warmup);
  if (workingRows.length === 0) return {};

  // 1. 各種目のセット群を整理し、種目ごとの全期間最大値（ウェイト: 1RM, 自重: レップ数）を算出
  // まず種目がウェイト種目（一度でも weight > 0 のセットがあるか）を判定
  const exerciseHasWeight: Record<number, boolean> = {};
  workingRows.forEach(r => {
    if (r.weight !== null && r.weight > 0) {
      exerciseHasWeight[r.exercise_id] = true;
    }
  });

  // 種目ごとの全期間最大値
  const allTimeMaxMap: Record<number, number> = {};
  workingRows.forEach(r => {
    const exId = r.exercise_id;
    const isWeight = !!exerciseHasWeight[exId];
    const w = r.weight !== null && r.weight > 0 ? r.weight : 0;
    const rep = r.reps !== null && r.reps > 0 ? r.reps : 0;

    let val = 0;
    if (isWeight) {
      if (w > 0 && rep > 0) {
        val = calculateRM(w, rep) || w;
      }
    } else {
      val = rep;
    }

    if (val > 0) {
      if (!allTimeMaxMap[exId] || val > allTimeMaxMap[exId]) {
        allTimeMaxMap[exId] = val;
      }
    }
  });

  // 2. ワークアウトごと、種目ごとのデータを集約
  const workoutExMap: Record<number, Record<number, { maxVal: number; volume: number }>> = {};
  const workoutTotalVol: Record<number, number> = {};

  workingRows.forEach(r => {
    const wId = r.workout_id;
    const exId = r.exercise_id;
    const isWeight = !!exerciseHasWeight[exId];
    const w = r.weight !== null && r.weight > 0 ? r.weight : 0;
    const rep = r.reps !== null && r.reps > 0 ? r.reps : 0;

    if (!workoutExMap[wId]) {
      workoutExMap[wId] = {};
      workoutTotalVol[wId] = 0;
    }

    let val = 0;
    let setVol = 0;
    if (isWeight) {
      if (w > 0 && rep > 0) {
        val = calculateRM(w, rep) || w;
        setVol = w * rep;
      }
    } else {
      val = rep;
    }

    workoutTotalVol[wId] = (workoutTotalVol[wId] || 0) + setVol;

    if (!workoutExMap[wId][exId]) {
      workoutExMap[wId][exId] = { maxVal: val, volume: setVol };
    } else {
      workoutExMap[wId][exId].maxVal = Math.max(workoutExMap[wId][exId].maxVal, val);
      workoutExMap[wId][exId].volume += setVol;
    }
  });

  // 3. 各ワークアウトのPR比率（全種目のPR比率の平均値）を算出
  const resultMap: Record<number, WorkoutPRStat> = {};

  Object.keys(workoutExMap).forEach(wIdStr => {
    const wId = Number(wIdStr);
    const exMap = workoutExMap[wId];
    const exIds = Object.keys(exMap).map(Number);
    const details: {
      exerciseId: number;
      ratio: number;
      isBodyweight: boolean;
      currentValue: number;
      maxValue: number;
    }[] = [];

    let sumRatio = 0;
    let validExCount = 0;

    exIds.forEach(exId => {
      const isWeight = !!exerciseHasWeight[exId];
      const currMax = exMap[exId].maxVal;
      const allMax = allTimeMaxMap[exId] || currMax;

      let ratio = 100;
      if (allMax > 0 && currMax > 0) {
        ratio = (currMax / allMax) * 100;
      } else if (currMax === 0 && allMax === 0) {
        ratio = 100;
      }

      details.push({
        exerciseId: exId,
        ratio: Math.round(ratio * 10) / 10,
        isBodyweight: !isWeight,
        currentValue: currMax,
        maxValue: allMax,
      });

      sumRatio += ratio;
      validExCount++;
    });

    const avgRatio = validExCount > 0 ? sumRatio / validExCount : 100;
    const actualVol = roundVolume(workoutTotalVol[wId] || 0);
    const roundedRatio = Math.round(avgRatio * 10) / 10;
    const prTargetVol = roundedRatio > 0 ? Math.round((actualVol * 100) / roundedRatio) : actualVol;

    resultMap[wId] = {
      workoutId: wId,
      actualVolume: actualVol,
      prTargetVolume: prTargetVol,
      prRatio: roundedRatio,
      exercisePRDetails: details,
    };
  });

  return resultMap;
};



