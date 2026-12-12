import { getDB, saveSetting } from '../db/database';

export type PlateCalcMode = 'standard' | 'superset';

export interface PlateCalculatorPersistedState {
  mode: PlateCalcMode;
  weightUnit: string;
  plateCalcBar: number;
  isCustomBar: boolean;
  customBarText: string;
  platesOnOneSide: number[];
  weight1Text: string;
  weight2Text: string;
}

export const PLATE_CALC_STORAGE_KEY = 'plate_calculator_last_state';

let memoryCache: PlateCalculatorPersistedState | null = null;

/**
 * 単位に応じた初期状態を生成する
 */
export function createDefaultPlateCalculatorState(
  weightUnit: string,
  mode: PlateCalcMode = 'standard'
): PlateCalculatorPersistedState {
  const defaultBar = weightUnit === 'lbs' ? 45 : 20;
  return {
    mode,
    weightUnit,
    plateCalcBar: defaultBar,
    isCustomBar: false,
    customBarText: String(defaultBar),
    platesOnOneSide: [],
    weight1Text: '',
    weight2Text: '',
  };
}

/**
 * JSON文字列を安全にパースして状態オブジェクトへ復元する。
 * 重量単位が切り替わっている場合はモードのみ保持し、重量関連を新単位の初期値へリセットする。
 */
export function parsePlateCalculatorState(
  raw: string | null | undefined,
  currentWeightUnit: string
): PlateCalculatorPersistedState | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }

    const mode: PlateCalcMode = parsed.mode === 'superset' ? 'superset' : 'standard';
    const savedUnit =
      typeof parsed.weightUnit === 'string' && parsed.weightUnit.length > 0
        ? parsed.weightUnit
        : currentWeightUnit;

    if (savedUnit !== currentWeightUnit) {
      return createDefaultPlateCalculatorState(currentWeightUnit, mode);
    }

    const defaultState = createDefaultPlateCalculatorState(currentWeightUnit, mode);
    const plateCalcBar =
      typeof parsed.plateCalcBar === 'number' &&
      Number.isFinite(parsed.plateCalcBar) &&
      parsed.plateCalcBar >= 0
        ? parsed.plateCalcBar
        : defaultState.plateCalcBar;

    const isCustomBar =
      typeof parsed.isCustomBar === 'boolean' ? parsed.isCustomBar : defaultState.isCustomBar;

    const customBarText =
      typeof parsed.customBarText === 'string' ? parsed.customBarText : String(plateCalcBar);

    const platesOnOneSide = Array.isArray(parsed.platesOnOneSide)
      ? parsed.platesOnOneSide.filter(
          (n): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0
        )
      : [];

    const weight1Text = typeof parsed.weight1Text === 'string' ? parsed.weight1Text : '';
    const weight2Text = typeof parsed.weight2Text === 'string' ? parsed.weight2Text : '';

    return {
      mode,
      weightUnit: currentWeightUnit,
      plateCalcBar,
      isCustomBar,
      customBarText,
      platesOnOneSide,
      weight1Text,
      weight2Text,
    };
  } catch {
    return null;
  }
}

/**
 * メモリキャッシュから現在の単位に適合した状態を取得する
 */
export function getCachedPlateCalculatorState(weightUnit: string): PlateCalculatorPersistedState {
  if (!memoryCache) {
    return createDefaultPlateCalculatorState(weightUnit);
  }
  if (memoryCache.weightUnit !== weightUnit) {
    const converted = createDefaultPlateCalculatorState(weightUnit, memoryCache.mode);
    memoryCache = converted;
    return converted;
  }
  return memoryCache;
}

/**
 * メモリキャッシュを更新する
 */
export function setCachedPlateCalculatorState(state: PlateCalculatorPersistedState): void {
  memoryCache = state;
}

/**
 * テスト用のメモリキャッシュ初期化ヘルパー
 */
export function resetPlateCalculatorMemoryCacheForTest(): void {
  memoryCache = null;
}

/**
 * SQLite settings テーブルから保存済みの計算状態を読み込む
 */
export async function loadPlateCalculatorStateFromDB(
  weightUnit: string
): Promise<PlateCalculatorPersistedState | null> {
  try {
    const conn = getDB();
    const row = await conn.getFirstAsync<{ value: string }>(
      'SELECT value FROM settings WHERE key = ?',
      [PLATE_CALC_STORAGE_KEY]
    );
    const parsed = parsePlateCalculatorState(row?.value, weightUnit);
    if (parsed) {
      memoryCache = parsed;
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * SQLite settings テーブルへ計算状態を永続化する
 */
export async function savePlateCalculatorStateToDB(
  state: PlateCalculatorPersistedState
): Promise<void> {
  try {
    memoryCache = state;
    await saveSetting(PLATE_CALC_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // テスト環境やDB未初期化時はメモリ保持のみ継続する
  }
}
