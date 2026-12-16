import { MealPresetItem } from '../db/types';

export interface AdjustedRecipeItem {
  item: MealPresetItem;
  actualAmount: number;
  included: boolean;
}

export interface RecipeNutritionTotals {
  calories: number;
  protein: number;
  fat: number;
  carbs: number;
  sodium: number;
  fiber: number;
}

/**
 * 全角数字や記号を半角に正規化して非負の数値を返す（不正値は 0）
 */
export function normalizeNumericInput(raw: string): number {
  if (!raw || typeof raw !== 'string') return 0;
  const half = raw
    .trim()
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[．。]/g, '.')
    .replace(/，/g, '');
  const parsed = parseFloat(half);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return parsed;
}

/**
 * 数値を見やすい表記にフォーマットする（例: 1.50 -> "1.5", 200.0 -> "200"）
 */
export function formatAmount(amount: number): string {
  if (!Number.isFinite(amount) || amount < 0) return '0';
  return String(parseFloat(amount.toFixed(2)));
}

/**
 * 単一食材・調味料の実測分量に応じた栄養素を算出する
 */
export function calculateItemNutrition(
  item: Pick<
    MealPresetItem,
    'calories' | 'protein' | 'fat' | 'carbs' | 'sodium' | 'fiber' | 'base_amount'
  >,
  actualAmount: number
): RecipeNutritionTotals {
  const safeBase =
    typeof item.base_amount === 'number' && Number.isFinite(item.base_amount) && item.base_amount > 0
      ? item.base_amount
      : 1;
  const safeActual = Number.isFinite(actualAmount) && actualAmount >= 0 ? actualAmount : 0;
  const ratio = safeActual / safeBase;

  return {
    calories: Math.round((item.calories || 0) * ratio),
    protein: parseFloat(((item.protein || 0) * ratio).toFixed(1)),
    fat: parseFloat(((item.fat || 0) * ratio).toFixed(1)),
    carbs: parseFloat(((item.carbs || 0) * ratio).toFixed(1)),
    sodium: parseFloat(((item.sodium || 0) * ratio).toFixed(1)),
    fiber: parseFloat(((item.fiber || 0) * ratio).toFixed(1)),
  };
}

/**
 * 選択・調整された食材群と取り分け比率からレシピ全体の合計栄養素を算出する
 */
export function calculateRecipeTotals(
  adjustedItems: AdjustedRecipeItem[],
  portionRatio: number = 1.0
): RecipeNutritionTotals {
  const safePortion =
    Number.isFinite(portionRatio) && portionRatio > 0 ? portionRatio : 1.0;

  let rawCal = 0;
  let rawP = 0;
  let rawF = 0;
  let rawC = 0;
  let rawNa = 0;
  let rawFib = 0;

  for (const entry of adjustedItems) {
    if (!entry.included) continue;
    const safeBase =
      typeof entry.item.base_amount === 'number' &&
      Number.isFinite(entry.item.base_amount) &&
      entry.item.base_amount > 0
        ? entry.item.base_amount
        : 1;
    const safeActual =
      Number.isFinite(entry.actualAmount) && entry.actualAmount >= 0
        ? entry.actualAmount
        : 0;
    const ratio = (safeActual / safeBase) * safePortion;

    rawCal += (entry.item.calories || 0) * ratio;
    rawP += (entry.item.protein || 0) * ratio;
    rawF += (entry.item.fat || 0) * ratio;
    rawC += (entry.item.carbs || 0) * ratio;
    rawNa += (entry.item.sodium || 0) * ratio;
    rawFib += (entry.item.fiber || 0) * ratio;
  }

  return {
    calories: Math.round(rawCal),
    protein: parseFloat(rawP.toFixed(1)),
    fat: parseFloat(rawF.toFixed(1)),
    carbs: parseFloat(rawC.toFixed(1)),
    sodium: parseFloat(rawNa.toFixed(1)),
    fiber: parseFloat(rawFib.toFixed(1)),
  };
}

/**
 * 単位と基準量に応じた +/- ボタンの増減ステップ幅を返す
 */
export function getSmartStep(baseAmount?: number, unit?: string): number {
  const u = (unit || '').trim();
  if (u === 'g' || u === 'ml') {
    const base = baseAmount && baseAmount > 0 ? baseAmount : 100;
    if (base <= 20) return 1;
    if (base <= 60) return 5;
    return 10;
  }
  if (['大さじ', '小さじ', '個', '枚', '本', '丁', 'パック', '片', '杯', '人前'].includes(u)) {
    return 0.5;
  }
  return 0.5;
}

/**
 * レシピの作り方手順（JSON文字列または改行テキスト）を配列にパースする
 */
export function parseRecipeSteps(raw?: string | null): string[] {
  if (!raw || typeof raw !== 'string') return [];
  const trimmed = raw.trim();
  if (!trimmed) return [];

  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed
          .map((s) => (typeof s === 'string' ? s.trim() : String(s ?? '').trim()))
          .filter((s) => s.length > 0);
      }
    } catch {
      // JSONパース失敗時は改行分割へフォールバック
    }
  }

  return trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

/**
 * 作り方手順の文字列配列をDB保存用のJSON文字列へシリアライズする
 */
export function serializeRecipeSteps(steps: string[]): string {
  const cleaned = steps.map((s) => s.trim()).filter((s) => s.length > 0);
  return JSON.stringify(cleaned);
}

/**
 * 記録される食事ログのメモ欄に、実際に使用した食材・調味料の分量を整形して記載する
 */
export function buildRecipeMealMemo(
  adjustedItems: Array<{
    name: string;
    actualAmount: number;
    unit?: string;
    included: boolean;
  }>,
  portionRatio: number = 1.0,
  recipeMemo?: string | null
): string {
  const usedParts = adjustedItems
    .filter((entry) => entry.included && entry.actualAmount > 0)
    .map((entry) => {
      const amtStr = formatAmount(entry.actualAmount);
      const unitStr = entry.unit ? entry.unit : '';
      return `${entry.name} ${amtStr}${unitStr}`;
    });

  const lines: string[] = [];
  if (usedParts.length > 0) {
    const portionNote =
      Number.isFinite(portionRatio) && portionRatio > 0 && portionRatio !== 1
        ? `（×${formatAmount(portionRatio)} 取り分け）`
        : '';
    lines.push(`【使用材料】${usedParts.join(' / ')}${portionNote}`);
  }
  if (recipeMemo && recipeMemo.trim()) {
    lines.push(recipeMemo.trim());
  }
  return lines.join('\n');
}
