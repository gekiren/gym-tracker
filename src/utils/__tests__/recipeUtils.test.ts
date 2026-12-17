import {
  buildRecipeDishName,
  buildRecipeMealMemo,
  calculateItemNutrition,
  calculateRecipeTotals,
  formatAmount,
  formatPortionLabel,
  getSmartStep,
  normalizeNumericInput,
  parsePortionInput,
  parseRecipeSteps,
  serializeRecipeSteps,
} from '../recipeUtils';
import { MealPresetItem } from '../../db/types';

describe('recipeUtils', () => {
  it('normalizes full-width numbers and invalid strings safely', () => {
    expect(normalizeNumericInput('２００')).toBe(200);
    expect(normalizeNumericInput('１．５')).toBe(1.5);
    expect(normalizeNumericInput(' 0.75 ')).toBe(0.75);
    expect(normalizeNumericInput('')).toBe(0);
    expect(normalizeNumericInput('-10')).toBe(0);
    expect(normalizeNumericInput('abc')).toBe(0);
  });

  it('formats amounts without trailing zeroes', () => {
    expect(formatAmount(200)).toBe('200');
    expect(formatAmount(1.5)).toBe('1.5');
    expect(formatAmount(0.25)).toBe('0.25');
    expect(formatAmount(-5)).toBe('0');
  });

  it('calculates proportional nutrition for adjusted ingredient amounts and guards zero base_amount', () => {
    const chicken: MealPresetItem = {
      id: 1,
      preset_id: 10,
      name: '鶏むね肉（皮なし）',
      item_category: 'ingredient',
      base_amount: 200,
      unit: 'g',
      calories: 210,
      protein: 46.6,
      fat: 3.8,
      carbs: 0,
      sodium: 0.2,
      fiber: 0,
    };

    // 200g -> 250g (1.25x)
    const scaled = calculateItemNutrition(chicken, 250);
    expect(scaled).toEqual({
      calories: 263,
      protein: 58.3,
      fat: 4.8,
      carbs: 0,
      sodium: 0.3,
      fiber: 0,
    });

    // Zero base_amount fallback to 1 without NaN/Infinity
    const zeroBase = { ...chicken, base_amount: 0 };
    const safeScaled = calculateItemNutrition(zeroBase, 2);
    expect(safeScaled.calories).toBe(420);
    expect(Number.isFinite(safeScaled.protein)).toBe(true);
  });

  it('calculates recipe totals respecting included flags and portionRatio', () => {
    const items: MealPresetItem[] = [
      {
        id: 1,
        preset_id: 1,
        name: '鶏むね肉',
        item_category: 'ingredient',
        base_amount: 200,
        unit: 'g',
        calories: 210,
        protein: 46.6,
        fat: 3.8,
        carbs: 0,
        sodium: 0.2,
        fiber: 0,
      },
      {
        id: 2,
        preset_id: 1,
        name: '醤油',
        item_category: 'seasoning',
        base_amount: 1,
        unit: '大さじ',
        calories: 13,
        protein: 1.4,
        fat: 0,
        carbs: 1.8,
        sodium: 2.6,
        fiber: 0,
      },
      {
        id: 3,
        preset_id: 1,
        name: 'ごま油',
        item_category: 'seasoning',
        base_amount: 1,
        unit: '小さじ',
        calories: 36,
        protein: 0,
        fat: 4.0,
        carbs: 0,
        sodium: 0,
        fiber: 0,
      },
    ];

    // Chicken 300g (1.5x), Soy sauce excluded, Sesame oil 0.5 tsp (0.5x), portionRatio 0.5
    const totals = calculateRecipeTotals(
      [
        { item: items[0], actualAmount: 300, included: true },
        { item: items[1], actualAmount: 1, included: false },
        { item: items[2], actualAmount: 0.5, included: true },
      ],
      0.5
    );

    // Raw total before portionRatio: chicken(315 cal, P69.9, F5.7, Na0.3) + oil(18 cal, F2.0) = 333 cal, P69.9, F7.7, Na0.3
    // * 0.5 => cal 167, P35.0, F3.85 (toFixed(1) -> 3.8), Na0.2
    expect(totals).toEqual({
      calories: 167,
      protein: 35,
      fat: 3.8,
      carbs: 0,
      sodium: 0.2,
      fiber: 0,
    });
  });

  it('selects appropriate stepper increments by unit and base_amount', () => {
    expect(getSmartStep(200, 'g')).toBe(10);
    expect(getSmartStep(50, 'g')).toBe(5);
    expect(getSmartStep(15, 'ml')).toBe(1);
    expect(getSmartStep(1, '大さじ')).toBe(0.5);
    expect(getSmartStep(2, '個')).toBe(0.5);
  });

  it('serializes and parses recipe steps from JSON and plain multiline text', () => {
    const serialized = serializeRecipeSteps([' 切る ', '', '焼く']);
    expect(parseRecipeSteps(serialized)).toEqual(['切る', '焼く']);
    expect(parseRecipeSteps('1行目\n\n2行目')).toEqual(['1行目', '2行目']);
    expect(parseRecipeSteps('')).toEqual([]);
  });

  it('builds readable memo with adjusted ingredients and portion note', () => {
    const memo = buildRecipeMealMemo(
      [
        { name: '鶏むね肉', actualAmount: 250, unit: 'g', included: true },
        { name: '塩', actualAmount: 1, unit: '小さじ', included: false },
        { name: '醤油', actualAmount: 1.5, unit: '大さじ', included: true },
      ],
      0.5,
      '弱火で焼く'
    );

    expect(memo).toContain('【使用材料】鶏むね肉 250g / 醤油 1.5大さじ（×0.5 取り分け）');
    expect(memo).not.toContain('塩');
    expect(memo).toContain('弱火で焼く');
  });

  it('parses fraction, percent, and decimal portion inputs safely', () => {
    expect(parsePortionInput('1/4')).toBe(0.25);
    expect(parsePortionInput('１／２')).toBe(0.5);
    expect(parsePortionInput('1/3')).toBeCloseTo(1 / 3, 5);
    expect(parsePortionInput('2/5')).toBe(0.4);
    expect(parsePortionInput('25%')).toBe(0.25);
    expect(parsePortionInput('５０％')).toBe(0.5);
    expect(parsePortionInput('0.75')).toBe(0.75);
    expect(parsePortionInput('×1.5')).toBe(1.5);
    expect(parsePortionInput('1/')).toBeNull();
    expect(parsePortionInput('0/4')).toBeNull();
    expect(parsePortionInput('1/0')).toBeNull();
    expect(parsePortionInput('0')).toBeNull();
    expect(parsePortionInput('-0.5')).toBeNull();
    expect(parsePortionInput('')).toBeNull();
  });

  it('formats portion labels and dish names clearly', () => {
    expect(formatPortionLabel(0.25)).toBe('1/4');
    expect(formatPortionLabel(0.5)).toBe('1/2');
    expect(formatPortionLabel(1 / 3)).toBe('1/3');
    expect(formatPortionLabel(0.33)).toBe('1/3');
    expect(formatPortionLabel(0.75)).toBe('3/4');
    expect(formatPortionLabel(0.2)).toBe('1/5');
    expect(formatPortionLabel(1 / 6)).toBe('1/6');
    expect(formatPortionLabel(1.5)).toBe('×1.5');
    expect(formatPortionLabel(1.0)).toBe('1x');

    expect(buildRecipeDishName('鶏むねトマト煮', 1.0)).toBe('鶏むねトマト煮');
    expect(buildRecipeDishName('鶏むねトマト煮', 0.5)).toBe('鶏むねトマト煮 (1/2)');
    expect(buildRecipeDishName('鶏むねトマト煮', 0.25)).toBe('鶏むねトマト煮 (1/4)');
    expect(buildRecipeDishName('鶏むねトマト煮', 1 / 3)).toBe('鶏むねトマト煮 (1/3)');
  });
});
