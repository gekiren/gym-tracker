/**
 * 種目に関する判定ユーティリティ関数
 */

/**
 * 種目がトレッドミル（ランニングマシン）かどうかを判定する
 */
export const isTreadmillExercise = (name?: string | null): boolean => {
  if (!name) return false;
  const n = name.trim().toLowerCase();
  return (
    n === 'トレッドミル' ||
    n === 'treadmill' ||
    n.includes('トレッドミル') ||
    n.includes('treadmill')
  );
};

/**
 * 種目の使用器具がバーベルかどうかを判定する
 */
export const isBarbellEquipment = (equipment?: string | null): boolean => {
  if (!equipment) return false;
  const normalized = equipment.trim().toLowerCase();
  return normalized === 'バーベル' || normalized === 'barbell';
};

export interface PlateCalcTargetSet {
  exId: string;
  setId: string;
}

export interface PlateCalcExerciseCandidate {
  id: string;
  sets?: Array<{
    id: string;
    is_completed?: boolean;
  }>;
}

/**
 * バーベル計算機を開く際の反映先セットを決定する。
 * 既に同じ種目内の未完了セットが選択されている場合はそれを維持し、
 * それ以外の場合は該当種目の最初の未完了セットを返す。
 */
export const resolvePlateCalcTargetSet = (
  exercise: PlateCalcExerciseCandidate,
  currentActiveSet: PlateCalcTargetSet | null
): PlateCalcTargetSet | null => {
  const sets = exercise.sets ?? [];
  if (currentActiveSet && currentActiveSet.exId === exercise.id) {
    const existing = sets.find((s) => s.id === currentActiveSet.setId);
    if (existing && !existing.is_completed) {
      return currentActiveSet;
    }
  }
  const firstIncomplete = sets.find((s) => !s.is_completed);
  if (!firstIncomplete) {
    return null;
  }
  return { exId: exercise.id, setId: firstIncomplete.id };
};
