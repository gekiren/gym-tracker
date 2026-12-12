/**
 * バーベルプレート計算ユーティリティ（通常計算・スーパーセット最小着脱計算）
 */

export const KG_PLATES = [25, 20, 15, 10, 5, 2.5, 1.25] as const;
export const LBS_PLATES = [45, 35, 25, 10, 5, 2.5] as const;

export const KG_BAR_PRESETS = [20, 10, 7] as const;
export const LBS_BAR_PRESETS = [45, 35] as const;

const WEIGHT_SCALE = 100;
const MAX_SIDE_WEIGHT = 500;

export interface PlateVisualSpec {
  height: number;
  width: number;
  color: string;
}

export interface PlateCountGroup {
  weight: number;
  count: number;
}

export interface SupersetWeightPlan {
  targetWeight: number;
  actualWeight: number;
  sideWeight: number;
  isExact: boolean;
  isBelowBar: boolean;
  /** この重量のときだけ共通ベースの外側に装着するプレート（片側・内側→外側順） */
  extraPlates: number[];
  /** バー片側に装着される全プレート（内側→外側順） */
  allPlates: number[];
}

export type SupersetTransitionMode = 'same' | 'add_only' | 'swap';

export interface SupersetPlateResult {
  barWeight: number;
  unit: string;
  /** 両方の重量でバーの内側に付けたままにするプレート（片側・内側→外側順） */
  commonPlates: number[];
  weight1: SupersetWeightPlan;
  weight2: SupersetWeightPlan;
  /** 2重量の切り替え1回あたりの片側着脱枚数 */
  changesPerSide: number;
  /** 2重量の切り替え1回あたりの両側合計着脱枚数 */
  totalChangesBothSides: number;
  mode: SupersetTransitionMode;
}

/**
 * 単位に応じた利用可能プレート一覧（重い順）を返す
 */
export function getAvailablePlates(weightUnit: string): readonly number[] {
  return weightUnit === 'lbs' ? LBS_PLATES : KG_PLATES;
}

/**
 * 単位に応じたバー重量プリセット一覧を返す
 */
export function getBarPresets(weightUnit: string): readonly number[] {
  return weightUnit === 'lbs' ? LBS_BAR_PRESETS : KG_BAR_PRESETS;
}

/**
 * プレート重量に応じたバー上の描画サイズ・色を返す
 */
export function getPlateVisualSpec(
  plateWeight: number,
  weightUnit: string,
  fallbackColor: string
): PlateVisualSpec {
  if (weightUnit === 'lbs') {
    switch (plateWeight) {
      case 45:
        return { height: 56, width: 30, color: '#e53935' };
      case 35:
        return { height: 56, width: 30, color: '#1e88e5' };
      case 25:
        return { height: 48, width: 30, color: '#43a047' };
      case 10:
        return { height: 40, width: 30, color: '#eeeeee' };
      case 5:
        return { height: 30, width: 30, color: '#424242' };
      case 2.5:
        return { height: 24, width: 30, color: '#ff9800' };
    }
  } else {
    switch (plateWeight) {
      case 25:
        return { height: 56, width: 30, color: '#e53935' };
      case 20:
        return { height: 56, width: 30, color: '#1e88e5' };
      case 15:
        return { height: 48, width: 30, color: '#fbc02d' };
      case 10:
        return { height: 40, width: 30, color: '#43a047' };
      case 5:
        return { height: 30, width: 30, color: '#eeeeee' };
      case 2.5:
        return { height: 24, width: 30, color: '#424242' };
      case 1.25:
        return { height: 18, width: 30, color: '#ff9800' };
    }
  }
  return { height: 20, width: 8, color: fallbackColor };
}

/**
 * プレート配列を同一重量ごとの枚数グループにまとめる（出現順を維持）
 */
export function groupPlatesSummary(plates: number[]): PlateCountGroup[] {
  const groups: PlateCountGroup[] = [];
  for (const w of plates) {
    const existing = groups.find((g) => g.weight === w);
    if (existing) {
      existing.count += 1;
    } else {
      groups.push({ weight: w, count: 1 });
    }
  }
  return groups;
}

interface NormalizedSideWeight {
  targetWeight: number;
  actualWeight: number;
  sideWeight: number;
  sideSlots: number;
  isExact: boolean;
  isBelowBar: boolean;
}

function normalizeTargetWeight(
  targetWeight: number,
  barWeight: number,
  stepUnits: number,
  maxSideSlots: number
): NormalizedSideWeight {
  const safeBar = Number.isFinite(barWeight) && barWeight >= 0 ? barWeight : 0;
  const safeTarget = Number.isFinite(targetWeight) ? targetWeight : safeBar;

  const barUnits = Math.round(safeBar * WEIGHT_SCALE);
  const targetUnits = Math.round(safeTarget * WEIGHT_SCALE);
  const diffUnits = targetUnits - barUnits;
  const isBelowBar = diffUnits < 0;

  const rawSideUnits = isBelowBar ? 0 : diffUnits / 2;
  const roundedSlots = Math.round(rawSideUnits / stepUnits);
  const clampedSlots = Math.max(0, Math.min(maxSideSlots, roundedSlots));
  const snappedSideUnits = clampedSlots * stepUnits;

  const isExact =
    !isBelowBar &&
    roundedSlots <= maxSideSlots &&
    diffUnits % 2 === 0 &&
    Math.round(rawSideUnits) === snappedSideUnits;

  return {
    targetWeight: safeTarget,
    actualWeight: (barUnits + snappedSideUnits * 2) / WEIGHT_SCALE,
    sideWeight: snappedSideUnits / WEIGHT_SCALE,
    sideSlots: clampedSlots,
    isExact,
    isBelowBar,
  };
}

function buildPlateDP(
  maxSlots: number,
  plates: readonly number[],
  stepUnits: number
): { dpCount: Int32Array; dpChoice: Int32Array } {
  const plateSlots = plates.map((p) => Math.round((p * WEIGHT_SCALE) / stepUnits));
  const dpCount = new Int32Array(maxSlots + 1);
  const dpChoice = new Int32Array(maxSlots + 1);
  dpCount.fill(0x3fffffff);
  dpChoice.fill(-1);
  dpCount[0] = 0;

  for (let s = 1; s <= maxSlots; s++) {
    for (let i = 0; i < plateSlots.length; i++) {
      const pSlot = plateSlots[i];
      if (pSlot <= s) {
        const candidate = dpCount[s - pSlot] + 1;
        if (candidate < dpCount[s]) {
          dpCount[s] = candidate;
          dpChoice[s] = i;
        }
      }
    }
  }

  return { dpCount, dpChoice };
}

function reconstructPlates(
  slots: number,
  plates: readonly number[],
  stepUnits: number,
  dpChoice: Int32Array
): number[] {
  const result: number[] = [];
  let remaining = slots;
  while (remaining > 0) {
    const idx = dpChoice[remaining];
    if (idx < 0) break;
    const plate = plates[idx];
    const pSlots = Math.round((plate * WEIGHT_SCALE) / stepUnits);
    result.push(plate);
    remaining -= pSlots;
  }
  result.sort((a, b) => b - a);
  return result;
}

/**
 * 2つの目標重量について、プレートの付け外し枚数が最小になる組み合わせを算出する。
 * 1) 1回あたりの総着脱枚数 |R| + |A| を最小化
 * 2) 同枚数の場合、既存プレートを外さずに済む（|R| = 0）組み合わせを優先
 * 3) さらに同点の場合、共通ベースプレート枚数 |B| が少ないものを優先
 */
export function calculateSupersetPlates(
  weight1: number,
  weight2: number,
  barWeight: number,
  weightUnit: string
): SupersetPlateResult {
  const plates = getAvailablePlates(weightUnit);
  const stepUnits = weightUnit === 'lbs' ? 250 : 125;
  const maxSideSlots = Math.floor((MAX_SIDE_WEIGHT * WEIGHT_SCALE) / stepUnits);
  const safeBar = Number.isFinite(barWeight) && barWeight >= 0 ? barWeight : 0;

  const w1 = normalizeTargetWeight(weight1, safeBar, stepUnits, maxSideSlots);
  const w2 = normalizeTargetWeight(weight2, safeBar, stepUnits, maxSideSlots);

  const isW1LighterOrEqual = w1.sideSlots <= w2.sideSlots;
  const lightSlots = isW1LighterOrEqual ? w1.sideSlots : w2.sideSlots;
  const heavySlots = isW1LighterOrEqual ? w2.sideSlots : w1.sideSlots;

  const { dpCount, dpChoice } = buildPlateDP(heavySlots, plates, stepUnits);

  let bestBaseSlots = lightSlots;
  let bestTotalChanges = Number.POSITIVE_INFINITY;
  let bestLightExtraCount = Number.POSITIVE_INFINITY;
  let bestCommonCount = Number.POSITIVE_INFINITY;

  for (let b = lightSlots; b >= 0; b--) {
    const lightExtra = dpCount[lightSlots - b];
    const heavyExtra = dpCount[heavySlots - b];
    const commonCount = dpCount[b];
    const totalChanges = lightExtra + heavyExtra;

    const isBetter =
      totalChanges < bestTotalChanges ||
      (totalChanges === bestTotalChanges &&
        (lightExtra < bestLightExtraCount ||
          (lightExtra === bestLightExtraCount && commonCount < bestCommonCount)));

    if (isBetter) {
      bestTotalChanges = totalChanges;
      bestLightExtraCount = lightExtra;
      bestCommonCount = commonCount;
      bestBaseSlots = b;
    }
  }

  const commonPlates = reconstructPlates(bestBaseSlots, plates, stepUnits, dpChoice);
  const lightExtraPlates = reconstructPlates(lightSlots - bestBaseSlots, plates, stepUnits, dpChoice);
  const heavyExtraPlates = reconstructPlates(heavySlots - bestBaseSlots, plates, stepUnits, dpChoice);

  const w1Extra = isW1LighterOrEqual ? lightExtraPlates : heavyExtraPlates;
  const w2Extra = isW1LighterOrEqual ? heavyExtraPlates : lightExtraPlates;

  const mode: SupersetTransitionMode =
    lightExtraPlates.length === 0 && heavyExtraPlates.length === 0
      ? 'same'
      : lightExtraPlates.length === 0
      ? 'add_only'
      : 'swap';

  return {
    barWeight: safeBar,
    unit: weightUnit,
    commonPlates,
    weight1: {
      targetWeight: w1.targetWeight,
      actualWeight: w1.actualWeight,
      sideWeight: w1.sideWeight,
      isExact: w1.isExact,
      isBelowBar: w1.isBelowBar,
      extraPlates: w1Extra,
      allPlates: [...commonPlates, ...w1Extra],
    },
    weight2: {
      targetWeight: w2.targetWeight,
      actualWeight: w2.actualWeight,
      sideWeight: w2.sideWeight,
      isExact: w2.isExact,
      isBelowBar: w2.isBelowBar,
      extraPlates: w2Extra,
      allPlates: [...commonPlates, ...w2Extra],
    },
    changesPerSide: bestTotalChanges,
    totalChangesBothSides: bestTotalChanges * 2,
    mode,
  };
}
