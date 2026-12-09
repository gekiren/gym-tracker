import { isTreadmillExercise } from './exerciseUtils';

/**
 * スタンス文字列を正規化し、空の場合は 'default' を返す。
 */
export const normalizeStanceKey = (
  stance?: string | null,
  variation?: string | null
): string => {
  const s = typeof stance === 'string' ? stance.trim() : '';
  if (s.length > 0) return s;
  const v = typeof variation === 'string' ? variation.trim() : '';
  if (v.length > 0) return v;
  return 'default';
};

/**
 * 自重種目の場合に加算する体重値を返す。
 */
export const getBodyweightOffset = (
  equipment?: string | null,
  bodyWeight?: number | null
): number => {
  if (equipment !== '自重') return 0;
  if (bodyWeight == null || !Number.isFinite(bodyWeight) || bodyWeight <= 0) return 0;
  return bodyWeight;
};

/**
 * 1RM%表示・計算の対象となる種目かどうかを判定する。
 * 有酸素運動・トレッドミル・プランクは対象外。
 */
export const isPercent1RMEligibleExercise = (
  name?: string | null,
  muscleGroup?: string | null
): boolean => {
  if (muscleGroup === '有酸素') return false;
  if (name === 'プランク') return false;
  if (name && isTreadmillExercise(name)) return false;
  return true;
};

/**
 * 重量が入力済み（%表示対象）とみなせるか判定する。
 */
export const hasEnteredWeightForPercent = (
  weight: number | null | undefined,
  equipment?: string | null
): boolean => {
  if (weight === null || weight === undefined || !Number.isFinite(weight)) return false;
  if (equipment === '自重') return weight >= 0;
  return weight > 0;
};

/**
 * 1セットの重量・回数から推定1RM（整数丸め済み）を算出する（Epley式）。
 * 自重種目の場合は設定体重を加算した総負荷で算出する。
 */
export const calculateSingleSet1RM = (
  weight: number | null | undefined,
  reps: number | null | undefined,
  equipment?: string | null,
  bodyWeight?: number | null
): number | null => {
  if (reps === null || reps === undefined || !Number.isFinite(reps) || reps < 1) {
    return null;
  }

  const bwOffset = getBodyweightOffset(equipment, bodyWeight);
  let totalWeight: number;

  if (equipment === '自重') {
    const added =
      weight !== null && weight !== undefined && Number.isFinite(weight) && weight >= 0
        ? weight
        : 0;
    totalWeight = added + bwOffset;
  } else {
    if (weight === null || weight === undefined || !Number.isFinite(weight) || weight <= 0) {
      return null;
    }
    totalWeight = weight;
  }

  if (totalWeight <= 0) return null;
  if (reps === 1) return Math.round(totalWeight);
  return Math.round(totalWeight * (1 + reps / 30));
};

/**
 * 入力重量が基準1RMの何%かを整数四捨五入で算出する。
 * 重量未入力または基準1RMが存在しない場合は null を返す。
 */
export const calculatePercentOf1RM = (
  weight: number | null | undefined,
  max1RM: number | null | undefined,
  equipment?: string | null,
  bodyWeight?: number | null
): number | null => {
  if (!hasEnteredWeightForPercent(weight, equipment)) return null;
  if (max1RM === null || max1RM === undefined || !Number.isFinite(max1RM) || max1RM <= 0) {
    return null;
  }

  const bwOffset = getBodyweightOffset(equipment, bodyWeight);
  const effectiveWeight = (weight as number) + bwOffset;
  if (effectiveWeight <= 0) return null;

  return Math.round((effectiveWeight / max1RM) * 100);
};

/**
 * 指定した重量増減ステップの最も近い倍数に丸める（数値の近い方へ収束）。
 */
export const roundToNearestStep = (value: number, step: number = 2.5): number => {
  if (!Number.isFinite(value)) return 0;
  const safeStep = Number.isFinite(step) && step > 0 ? step : 2.5;
  const rounded = Math.round(value / safeStep) * safeStep;
  const clean = Math.round(rounded * 1000) / 1000;
  return clean === 0 ? 0 : clean;
};

/**
 * 1RMに対する目標%から、重量増減ステップに沿った重量（kg/lbs）を算出する。
 * 自重種目の場合は総負荷から体重を差し引き、最小0でクランプする。
 */
export const resolveWeightFrom1RMPercent = (
  percent: number | null | undefined,
  max1RM: number | null | undefined,
  weightStep?: number | null,
  equipment?: string | null,
  bodyWeight?: number | null
): number | null => {
  if (percent === null || percent === undefined || !Number.isFinite(percent) || percent <= 0) {
    return null;
  }
  if (max1RM === null || max1RM === undefined || !Number.isFinite(max1RM) || max1RM <= 0) {
    return null;
  }

  const targetTotal = max1RM * (percent / 100);
  const bwOffset = getBodyweightOffset(equipment, bodyWeight);
  const rawWeight = equipment === '自重' ? targetTotal - bwOffset : targetTotal;
  const stepped = roundToNearestStep(rawWeight, weightStep ?? 2.5);
  return Math.max(0, stepped);
};
