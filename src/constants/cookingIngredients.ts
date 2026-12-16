import { MealPreset, MealPresetItem, MealPresetItemCategory } from '../db/types';
import { serializeRecipeSteps } from '../utils/recipeUtils';

export const COOKING_UNITS = [
  'g',
  'ml',
  '大さじ',
  '小さじ',
  '個',
  '枚',
  '本',
  '丁',
  'パック',
  '片',
  '杯',
  '人前',
] as const;

export type IngredientCatalogGroup = 'protein' | 'veggie' | 'carb' | 'dairy' | 'seasoning';

export interface CookingIngredientTemplate {
  id: string;
  name: string;
  group: IngredientCatalogGroup;
  item_category: MealPresetItemCategory;
  base_amount: number;
  unit: string;
  calories: number;
  protein: number;
  fat: number;
  carbs: number;
  sodium: number;
  fiber: number;
}

export const INGREDIENT_GROUP_LABELS: { key: IngredientCatalogGroup | 'all'; label: string }[] = [
  { key: 'all', label: 'すべて' },
  { key: 'protein', label: '🥩 肉・魚・卵' },
  { key: 'veggie', label: '🥦 野菜・きのこ' },
  { key: 'carb', label: '🍚 主食・麺' },
  { key: 'dairy', label: '🧀 乳・その他' },
  { key: 'seasoning', label: '🧂 調味料・油' },
];

/**
 * 自炊用 定番食材・調味料カタログ（日本食品標準成分表ベースの一般的な目安値）
 */
export const COOKING_INGREDIENT_CATALOG: CookingIngredientTemplate[] = [
  // 肉・魚・卵・大豆
  { id: 'chicken_breast_skinless', name: '鶏むね肉（皮なし）', group: 'protein', item_category: 'ingredient', base_amount: 100, unit: 'g', calories: 105, protein: 23.3, fat: 1.9, carbs: 0, sodium: 0.1, fiber: 0 },
  { id: 'chicken_breast_skin', name: '鶏むね肉（皮つき）', group: 'protein', item_category: 'ingredient', base_amount: 100, unit: 'g', calories: 133, protein: 21.3, fat: 5.9, carbs: 0, sodium: 0.1, fiber: 0 },
  { id: 'chicken_thigh_skinless', name: '鶏もも肉（皮なし）', group: 'protein', item_category: 'ingredient', base_amount: 100, unit: 'g', calories: 113, protein: 19.0, fat: 3.9, carbs: 0, sodium: 0.2, fiber: 0 },
  { id: 'chicken_thigh_skin', name: '鶏もも肉（皮つき）', group: 'protein', item_category: 'ingredient', base_amount: 100, unit: 'g', calories: 190, protein: 16.6, fat: 14.2, carbs: 0, sodium: 0.2, fiber: 0 },
  { id: 'chicken_tender', name: '鶏ささみ', group: 'protein', item_category: 'ingredient', base_amount: 100, unit: 'g', calories: 98, protein: 23.9, fat: 0.8, carbs: 0, sodium: 0.1, fiber: 0 },
  { id: 'pork_loin', name: '豚ロース（赤身・脂身つき）', group: 'protein', item_category: 'ingredient', base_amount: 100, unit: 'g', calories: 248, protein: 19.3, fat: 19.2, carbs: 0.2, sodium: 0.1, fiber: 0 },
  { id: 'pork_belly', name: '豚バラ肉', group: 'protein', item_category: 'ingredient', base_amount: 100, unit: 'g', calories: 366, protein: 14.4, fat: 35.4, carbs: 0.1, sodium: 0.1, fiber: 0 },
  { id: 'pork_shoulder', name: '豚こま切れ肉', group: 'protein', item_category: 'ingredient', base_amount: 100, unit: 'g', calories: 185, protein: 19.5, fat: 11.5, carbs: 0.2, sodium: 0.1, fiber: 0 },
  { id: 'beef_pork_mince', name: '合い挽き肉', group: 'protein', item_category: 'ingredient', base_amount: 100, unit: 'g', calories: 236, protein: 18.0, fat: 17.6, carbs: 0.3, sodium: 0.2, fiber: 0 },
  { id: 'salmon', name: '鮭（生・切り身）', group: 'protein', item_category: 'ingredient', base_amount: 80, unit: 'g', calories: 106, protein: 17.8, fat: 3.6, carbs: 0.1, sodium: 0.1, fiber: 0 },
  { id: 'mackerel', name: 'さば（生）', group: 'protein', item_category: 'ingredient', base_amount: 100, unit: 'g', calories: 211, protein: 20.6, fat: 16.8, carbs: 0.3, sodium: 0.3, fiber: 0 },
  { id: 'egg', name: '卵（全卵 M〜L）', group: 'protein', item_category: 'ingredient', base_amount: 1, unit: '個', calories: 76, protein: 6.2, fat: 5.2, carbs: 0.2, sodium: 0.2, fiber: 0 },
  { id: 'tofu_momen', name: '木綿豆腐', group: 'protein', item_category: 'ingredient', base_amount: 150, unit: 'g', calories: 110, protein: 10.5, fat: 7.4, carbs: 0.6, sodium: 0, fiber: 1.7 },
  { id: 'tofu_kinu', name: '絹ごし豆腐', group: 'protein', item_category: 'ingredient', base_amount: 150, unit: 'g', calories: 84, protein: 8.0, fat: 5.3, carbs: 1.7, sodium: 0, fiber: 1.4 },
  { id: 'natto', name: '納豆', group: 'protein', item_category: 'ingredient', base_amount: 1, unit: 'パック', calories: 84, protein: 7.4, fat: 4.5, carbs: 5.4, sodium: 0.5, fiber: 3.0 },

  // 野菜・きのこ
  { id: 'broccoli', name: 'ブロッコリー', group: 'veggie', item_category: 'ingredient', base_amount: 100, unit: 'g', calories: 37, protein: 5.4, fat: 0.6, carbs: 6.6, sodium: 0, fiber: 5.1 },
  { id: 'cabbage', name: 'キャベツ', group: 'veggie', item_category: 'ingredient', base_amount: 100, unit: 'g', calories: 21, protein: 1.3, fat: 0.2, carbs: 5.2, sodium: 0, fiber: 1.8 },
  { id: 'onion', name: '玉ねぎ', group: 'veggie', item_category: 'ingredient', base_amount: 100, unit: 'g', calories: 33, protein: 1.0, fat: 0.1, carbs: 8.4, sodium: 0, fiber: 1.5 },
  { id: 'carrot', name: 'にんじん', group: 'veggie', item_category: 'ingredient', base_amount: 100, unit: 'g', calories: 35, protein: 0.7, fat: 0.2, carbs: 9.3, sodium: 0.1, fiber: 2.8 },
  { id: 'moyashi', name: 'もやし', group: 'veggie', item_category: 'ingredient', base_amount: 200, unit: 'g', calories: 30, protein: 3.4, fat: 0.2, carbs: 5.2, sodium: 0, fiber: 2.6 },
  { id: 'spinach', name: 'ほうれん草', group: 'veggie', item_category: 'ingredient', base_amount: 100, unit: 'g', calories: 18, protein: 2.2, fat: 0.4, carbs: 3.1, sodium: 0, fiber: 2.8 },
  { id: 'green_pepper', name: 'ピーマン', group: 'veggie', item_category: 'ingredient', base_amount: 100, unit: 'g', calories: 20, protein: 0.9, fat: 0.2, carbs: 5.1, sodium: 0, fiber: 2.3 },
  { id: 'negi', name: '長ねぎ', group: 'veggie', item_category: 'ingredient', base_amount: 50, unit: 'g', calories: 16, protein: 0.6, fat: 0.1, carbs: 3.9, sodium: 0, fiber: 1.1 },
  { id: 'shimeji', name: 'ぶなしめじ', group: 'veggie', item_category: 'ingredient', base_amount: 100, unit: 'g', calories: 22, protein: 2.7, fat: 0.5, carbs: 4.8, sodium: 0, fiber: 3.0 },
  { id: 'eringi', name: 'エリンギ', group: 'veggie', item_category: 'ingredient', base_amount: 100, unit: 'g', calories: 22, protein: 2.8, fat: 0.4, carbs: 5.1, sodium: 0, fiber: 3.4 },

  // 主食・穀類
  { id: 'rice_cooked', name: '白米（炊飯後）', group: 'carb', item_category: 'ingredient', base_amount: 150, unit: 'g', calories: 234, protein: 3.8, fat: 0.5, carbs: 55.7, sodium: 0, fiber: 0.5 },
  { id: 'brown_rice', name: '玄米（炊飯後）', group: 'carb', item_category: 'ingredient', base_amount: 150, unit: 'g', calories: 228, protein: 4.2, fat: 1.5, carbs: 53.4, sodium: 0, fiber: 2.1 },
  { id: 'oatmeal', name: 'オートミール（乾燥）', group: 'carb', item_category: 'ingredient', base_amount: 30, unit: 'g', calories: 105, protein: 4.1, fat: 1.7, carbs: 20.7, sodium: 0, fiber: 2.8 },
  { id: 'pasta_dry', name: 'パスタ（乾麺）', group: 'carb', item_category: 'ingredient', base_amount: 100, unit: 'g', calories: 356, protein: 12.2, fat: 1.9, carbs: 72.6, sodium: 0, fiber: 3.2 },
  { id: 'udon', name: '冷凍うどん', group: 'carb', item_category: 'ingredient', base_amount: 1, unit: '玉', calories: 210, protein: 5.2, fat: 0.8, carbs: 44.8, sodium: 0.7, fiber: 1.6 },

  // 乳・その他
  { id: 'milk', name: '牛乳', group: 'dairy', item_category: 'ingredient', base_amount: 200, unit: 'ml', calories: 122, protein: 6.6, fat: 7.6, carbs: 9.6, sodium: 0.2, fiber: 0 },
  { id: 'cheese_slice', name: 'とろけるチーズ', group: 'dairy', item_category: 'ingredient', base_amount: 1, unit: '枚', calories: 58, protein: 3.8, fat: 4.6, carbs: 0.3, sodium: 0.4, fiber: 0 },
  { id: 'kimchi', name: 'キムチ', group: 'dairy', item_category: 'ingredient', base_amount: 50, unit: 'g', calories: 14, protein: 1.0, fat: 0.2, carbs: 2.7, sodium: 1.1, fiber: 1.2 },

  // 調味料・油
  { id: 'olive_oil', name: 'オリーブオイル', group: 'seasoning', item_category: 'seasoning', base_amount: 1, unit: '大さじ', calories: 108, protein: 0, fat: 12.0, carbs: 0, sodium: 0, fiber: 0 },
  { id: 'sesame_oil', name: 'ごま油', group: 'seasoning', item_category: 'seasoning', base_amount: 1, unit: '小さじ', calories: 36, protein: 0, fat: 4.0, carbs: 0, sodium: 0, fiber: 0 },
  { id: 'salad_oil', name: 'サラダ油', group: 'seasoning', item_category: 'seasoning', base_amount: 1, unit: '大さじ', calories: 108, protein: 0, fat: 12.0, carbs: 0, sodium: 0, fiber: 0 },
  { id: 'butter', name: 'バター', group: 'seasoning', item_category: 'seasoning', base_amount: 10, unit: 'g', calories: 70, protein: 0.1, fat: 8.1, carbs: 0, sodium: 0.2, fiber: 0 },
  { id: 'soy_sauce', name: '醤油', group: 'seasoning', item_category: 'seasoning', base_amount: 1, unit: '大さじ', calories: 13, protein: 1.4, fat: 0, carbs: 1.8, sodium: 2.6, fiber: 0 },
  { id: 'mirin', name: '本みりん', group: 'seasoning', item_category: 'seasoning', base_amount: 1, unit: '大さじ', calories: 43, protein: 0, fat: 0, carbs: 7.8, sodium: 0, fiber: 0 },
  { id: 'sake', name: '料理酒', group: 'seasoning', item_category: 'seasoning', base_amount: 1, unit: '大さじ', calories: 15, protein: 0.1, fat: 0, carbs: 0.8, sodium: 0.3, fiber: 0 },
  { id: 'sugar', name: '砂糖', group: 'seasoning', item_category: 'seasoning', base_amount: 1, unit: '小さじ', calories: 12, protein: 0, fat: 0, carbs: 3.0, sodium: 0, fiber: 0 },
  { id: 'salt', name: '食塩', group: 'seasoning', item_category: 'seasoning', base_amount: 1, unit: '小さじ', calories: 0, protein: 0, fat: 0, carbs: 0, sodium: 6.0, fiber: 0 },
  { id: 'miso', name: '味噌', group: 'seasoning', item_category: 'seasoning', base_amount: 1, unit: '大さじ', calories: 35, protein: 2.3, fat: 1.1, carbs: 4.0, sodium: 2.2, fiber: 0.9 },
  { id: 'mentsuyu_3x', name: 'めんつゆ（3倍濃縮）', group: 'seasoning', item_category: 'seasoning', base_amount: 1, unit: '大さじ', calories: 18, protein: 0.7, fat: 0, carbs: 3.9, sodium: 2.1, fiber: 0 },
  { id: 'shio_koji', name: '塩麹', group: 'seasoning', item_category: 'seasoning', base_amount: 1, unit: '大さじ', calories: 25, protein: 0.5, fat: 0.1, carbs: 5.6, sodium: 1.9, fiber: 0.2 },
  { id: 'oyster_sauce', name: 'オイスターソース', group: 'seasoning', item_category: 'seasoning', base_amount: 1, unit: '大さじ', calories: 19, protein: 0.7, fat: 0, carbs: 4.0, sodium: 2.1, fiber: 0 },
  { id: 'mayonnaise', name: 'マヨネーズ', group: 'seasoning', item_category: 'seasoning', base_amount: 1, unit: '大さじ', calories: 80, protein: 0.2, fat: 8.6, carbs: 0.4, sodium: 0.2, fiber: 0 },
  { id: 'ketchup', name: 'トマトケチャップ', group: 'seasoning', item_category: 'seasoning', base_amount: 1, unit: '大さじ', calories: 16, protein: 0.3, fat: 0, carbs: 4.0, sodium: 0.5, fiber: 0.2 },
  { id: 'chicken_bouillon', name: '鶏がらスープの素', group: 'seasoning', item_category: 'seasoning', base_amount: 1, unit: '小さじ', calories: 6, protein: 0.2, fat: 0.1, carbs: 1.1, sodium: 1.2, fiber: 0 },
  { id: 'ginger_tube', name: 'おろし生姜（チューブ）', group: 'seasoning', item_category: 'seasoning', base_amount: 1, unit: '小さじ', calories: 3, protein: 0, fat: 0, carbs: 0.6, sodium: 0.2, fiber: 0.1 },
  { id: 'garlic_tube', name: 'おろしにんにく（チューブ）', group: 'seasoning', item_category: 'seasoning', base_amount: 1, unit: '小さじ', calories: 6, protein: 0.2, fat: 0, carbs: 1.2, sodium: 0.2, fiber: 0.1 },
];

export interface SampleRecipeDefinition {
  preset: Omit<MealPreset, 'id'>;
  items: Omit<MealPresetItem, 'id' | 'preset_id'>[];
}

export const buildSampleHomeRecipes = (): SampleRecipeDefinition[] => {
  const now = Date.now();
  return [
    {
      preset: {
        name: '鶏むねとブロッコリーの塩麹炒め',
        meal_type: 'dinner',
        preset_kind: 'recipe',
        servings: 1,
        cooking_time_minutes: 15,
        memo: '高タンパク・低脂質の定番筋トレ自炊メニュー。鶏むね肉を塩麹に10分漬けると柔らかく仕上がります。',
        recipe_steps: serializeRecipeSteps([
          '鶏むね肉をひと口大のそぎ切りにし、塩麹と酒をもみ込んで10分ほど置く。',
          'ブロッコリーは小房に分け、耐熱容器に入れてラップをし、電子レンジ（600W）で約2分加熱する。',
          'フライパンにごま油を中火で熱し、鶏むね肉を両面に焼き色がつくまで3〜4分焼く。',
          'おろしにんにくとブロッコリーを加えて1〜2分さっと炒め合わせ、黒こしょう（お好み）を振って完成。',
        ]),
        sort_order: 0,
        created_at: now,
      },
      items: [
        { name: '鶏むね肉（皮なし）', item_category: 'ingredient', base_amount: 200, unit: 'g', calories: 210, protein: 46.6, fat: 3.8, carbs: 0, sodium: 0.2, fiber: 0, sort_order: 0 },
        { name: 'ブロッコリー', item_category: 'ingredient', base_amount: 100, unit: 'g', calories: 37, protein: 5.4, fat: 0.6, carbs: 6.6, sodium: 0, fiber: 5.1, sort_order: 1 },
        { name: '塩麹', item_category: 'seasoning', base_amount: 1, unit: '大さじ', calories: 25, protein: 0.5, fat: 0.1, carbs: 5.6, sodium: 1.9, fiber: 0.2, sort_order: 2 },
        { name: '料理酒', item_category: 'seasoning', base_amount: 1, unit: '大さじ', calories: 15, protein: 0.1, fat: 0, carbs: 0.8, sodium: 0.3, fiber: 0, sort_order: 3 },
        { name: 'ごま油', item_category: 'seasoning', base_amount: 1, unit: '小さじ', calories: 36, protein: 0, fat: 4.0, carbs: 0, sodium: 0, fiber: 0, sort_order: 4 },
        { name: 'おろしにんにく（チューブ）', item_category: 'seasoning', base_amount: 1, unit: '小さじ', calories: 6, protein: 0.2, fat: 0, carbs: 1.2, sodium: 0.2, fiber: 0.1, sort_order: 5 },
      ],
    },
    {
      preset: {
        name: '高タンパク親子丼',
        meal_type: 'lunch',
        preset_kind: 'recipe',
        servings: 1,
        cooking_time_minutes: 12,
        memo: '皮なし鶏むね（またはもも）と卵2個で作るボリューム丼。白米の量で糖質を調整できます。',
        recipe_steps: serializeRecipeSteps([
          '玉ねぎは薄切りにし、鶏肉はひと口大に切る。卵は軽く溶いておく（混ぜすぎないのがコツ）。',
          '小さめのフライパンにめんつゆ、水大さじ3、みりん、玉ねぎを入れて中火にかけ、玉ねぎが透き通るまで2〜3分煮る。',
          '鶏肉を加えて色が変わるまで煮たら、溶き卵の2/3を回し入れて蓋をし、30秒〜1分待つ。',
          '残りの溶き卵を流し入れて10秒ほどで火を止め、器に盛ったご飯の上に乗せて完成。',
        ]),
        sort_order: 1,
        created_at: now + 1,
      },
      items: [
        { name: '白米（炊飯後）', item_category: 'ingredient', base_amount: 150, unit: 'g', calories: 234, protein: 3.8, fat: 0.5, carbs: 55.7, sodium: 0, fiber: 0.5, sort_order: 0 },
        { name: '鶏むね肉（皮なし）', item_category: 'ingredient', base_amount: 150, unit: 'g', calories: 158, protein: 35.0, fat: 2.9, carbs: 0, sodium: 0.2, fiber: 0, sort_order: 1 },
        { name: '卵（全卵 M〜L）', item_category: 'ingredient', base_amount: 2, unit: '個', calories: 152, protein: 12.4, fat: 10.4, carbs: 0.4, sodium: 0.4, fiber: 0, sort_order: 2 },
        { name: '玉ねぎ', item_category: 'ingredient', base_amount: 60, unit: 'g', calories: 20, protein: 0.6, fat: 0.1, carbs: 5.0, sodium: 0, fiber: 0.9, sort_order: 3 },
        { name: 'めんつゆ（3倍濃縮）', item_category: 'seasoning', base_amount: 1.5, unit: '大さじ', calories: 27, protein: 1.1, fat: 0, carbs: 5.9, sodium: 3.2, fiber: 0, sort_order: 4 },
        { name: '本みりん', item_category: 'seasoning', base_amount: 1, unit: '小さじ', calories: 14, protein: 0, fat: 0, carbs: 2.6, sodium: 0, fiber: 0, sort_order: 5 },
      ],
    },
    {
      preset: {
        name: '豚肉ともやしのレンジ蒸し',
        meal_type: 'dinner',
        preset_kind: 'recipe',
        servings: 1,
        cooking_time_minutes: 8,
        memo: '油を使わずレンジだけで作れる時短ヘルシー自炊。ポン酢やめんつゆでさっぱり。',
        recipe_steps: serializeRecipeSteps([
          '耐熱皿にもやしを広げ、その上に豚こま切れ肉を重ならないように広げて乗せる。',
          '料理酒を全体に回しかけ、ふんわりラップをする。',
          '電子レンジ（600W）で4〜5分、豚肉に完全に火が通るまで加熱する。',
          '水気を軽く切り、醤油とおろし生姜を回しかけ、仕上げにごま油を少し垂らして完成。',
        ]),
        sort_order: 2,
        created_at: now + 2,
      },
      items: [
        { name: '豚こま切れ肉', item_category: 'ingredient', base_amount: 150, unit: 'g', calories: 278, protein: 29.3, fat: 17.3, carbs: 0.3, sodium: 0.2, fiber: 0, sort_order: 0 },
        { name: 'もやし', item_category: 'ingredient', base_amount: 200, unit: 'g', calories: 30, protein: 3.4, fat: 0.2, carbs: 5.2, sodium: 0, fiber: 2.6, sort_order: 1 },
        { name: '料理酒', item_category: 'seasoning', base_amount: 1, unit: '大さじ', calories: 15, protein: 0.1, fat: 0, carbs: 0.8, sodium: 0.3, fiber: 0, sort_order: 2 },
        { name: '醤油', item_category: 'seasoning', base_amount: 1, unit: '大さじ', calories: 13, protein: 1.4, fat: 0, carbs: 1.8, sodium: 2.6, fiber: 0, sort_order: 3 },
        { name: 'おろし生姜（チューブ）', item_category: 'seasoning', base_amount: 1, unit: '小さじ', calories: 3, protein: 0, fat: 0, carbs: 0.6, sodium: 0.2, fiber: 0.1, sort_order: 4 },
        { name: 'ごま油', item_category: 'seasoning', base_amount: 0.5, unit: '小さじ', calories: 18, protein: 0, fat: 2.0, carbs: 0, sodium: 0, fiber: 0, sort_order: 5 },
      ],
    },
  ];
};
