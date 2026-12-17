import React, { useState, useEffect, useMemo } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Pressable,
  StyleSheet,
  ScrollView,
  Alert,
  KeyboardAvoidingView,
  Platform,
  LayoutAnimation,
  UIManager,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import {
  MealPresetWithItems,
  MealPreset,
  MealPresetItem,
  MealPresetItemCategory,
  MealFavorite,
  MealLog,
} from '../../src/db/types';
import { useAppTheme } from '../../src/theme';
import { ConfirmModal } from '../ui/ConfirmModal';
import { getDefaultMealType } from '../../src/utils/nutritionUtils';
import {
  calculateRecipeTotals,
  formatAmount,
  normalizeNumericInput,
  parseRecipeSteps,
  serializeRecipeSteps,
} from '../../src/utils/recipeUtils';
import {
  COOKING_INGREDIENT_CATALOG,
  COOKING_UNITS,
  CookingIngredientTemplate,
  INGREDIENT_GROUP_LABELS,
  IngredientCatalogGroup,
  buildSampleHomeRecipes,
} from '../../src/constants/cookingIngredients';
import { analyzeRecipeText } from '../../src/services/nutritionAiService';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const MEAL_TYPES = [
  { key: 'breakfast', label: '🌅 朝食' },
  { key: 'lunch', label: '☀️ 昼食' },
  { key: 'dinner', label: '🌙 夕食' },
  { key: 'snack', label: '☕ 間食' },
] as const;

interface Props {
  visible: boolean;
  recipes: MealPresetWithItems[];
  favorites: MealFavorite[];
  historyLogs: MealLog[];
  initialEditingRecipe?: MealPresetWithItems | null;
  onClose: () => void;
  onAddRecipe: (
    preset: Omit<MealPreset, 'id'>,
    items: Omit<MealPresetItem, 'id' | 'preset_id'>[]
  ) => Promise<void>;
  onAddRecipesBatch?: (
    entries: Array<{
      preset: Omit<MealPreset, 'id'>;
      items: Omit<MealPresetItem, 'id' | 'preset_id'>[];
    }>
  ) => Promise<void>;
  onUpdateRecipe: (
    id: number,
    preset: Partial<Omit<MealPreset, 'id'>>,
    items?: Omit<MealPresetItem, 'id' | 'preset_id'>[]
  ) => Promise<void>;
  onDeleteRecipe: (id: number) => Promise<void>;
  onUpdateOrder: (orders: { id: number; sort_order: number }[]) => Promise<void>;
  onOpenExternalAiSync?: () => void;
}

type SubDialogType =
  | 'catalog_select'
  | 'manual_item'
  | 'favorite_select'
  | 'history_select'
  | 'bulk_steps'
  | null;

export default function ManageRecipesModal({
  visible,
  recipes,
  favorites,
  historyLogs,
  initialEditingRecipe,
  onClose,
  onAddRecipe,
  onAddRecipesBatch,
  onUpdateRecipe,
  onDeleteRecipe,
  onUpdateOrder,
  onOpenExternalAiSync,
}: Props) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [editingRecipe, setEditingRecipe] = useState<MealPresetWithItems | 'new' | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  // レシピ基本フォーム
  const [formName, setFormName] = useState('');
  const [formMealType, setFormMealType] = useState<string>(getDefaultMealType());
  const [formServings, setFormServings] = useState('1');
  const [formCookingTime, setFormCookingTime] = useState('');
  const [formMemo, setFormMemo] = useState('');
  const [formItems, setFormItems] = useState<Omit<MealPresetItem, 'id' | 'preset_id'>[]>([]);
  const [formSteps, setFormSteps] = useState<string[]>(['']);

  // AIレシピ生成ステート
  const [aiPromptText, setAiPromptText] = useState('');
  const [isAiGenerating, setIsAiGenerating] = useState(false);

  // サブダイアログ
  const [subDialog, setSubDialog] = useState<SubDialogType>(null);
  const [editingItemIndex, setEditingItemIndex] = useState<number | null>(null);

  // カタログ検索
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogGroup, setCatalogGroup] = useState<IngredientCatalogGroup | 'all'>('all');
  const [catalogAddedCount, setCatalogAddedCount] = useState<Record<string, number>>({});

  // 手動/編集アイテムフォーム
  const [itemCategory, setItemCategory] = useState<MealPresetItemCategory>('ingredient');
  const [itemName, setItemName] = useState('');
  const [itemBaseAmount, setItemBaseAmount] = useState('100');
  const [itemUnit, setItemUnit] = useState('g');
  const [itemCal, setItemCal] = useState('');
  const [itemP, setItemP] = useState('');
  const [itemF, setItemF] = useState('');
  const [itemC, setItemC] = useState('');
  const [itemNa, setItemNa] = useState('');
  const [itemFib, setItemFib] = useState('');

  // 手順一括貼り付け
  const [bulkStepsText, setBulkStepsText] = useState('');

  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (visible && initialEditingRecipe) {
      startEditRecipe(initialEditingRecipe);
    } else if (!visible) {
      setEditingRecipe(null);
      setSubDialog(null);
    }
  }, [visible, initialEditingRecipe]);

  const startNewRecipe = () => {
    setFormName('');
    setFormMealType('dinner');
    setFormServings('1');
    setFormCookingTime('');
    setFormMemo('');
    setFormItems([]);
    setFormSteps(['']);
    setAiPromptText('');
    setEditingRecipe('new');
  };

  const startEditRecipe = (recipe: MealPresetWithItems) => {
    setFormName(recipe.name || '');
    setFormMealType(recipe.meal_type || 'dinner');
    setFormServings(formatAmount(recipe.servings ?? 1));
    setFormCookingTime(recipe.cooking_time_minutes ? String(recipe.cooking_time_minutes) : '');
    setFormMemo(recipe.memo || '');
    setFormItems(
      recipe.items.map((item) => ({
        name: item.name,
        calories: item.calories || 0,
        protein: item.protein || 0,
        fat: item.fat || 0,
        carbs: item.carbs || 0,
        sodium: item.sodium || 0,
        fiber: item.fiber || 0,
        memo: item.memo,
        sort_order: item.sort_order,
        item_category: item.item_category || 'ingredient',
        base_amount: item.base_amount ?? 1,
        unit: item.unit || 'g',
      }))
    );
    const parsedSteps = parseRecipeSteps(recipe.recipe_steps);
    setFormSteps(parsedSteps.length > 0 ? parsedSteps : ['']);
    setAiPromptText('');
    setEditingRecipe(recipe);
  };

  const handleImportSamples = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    const samples = buildSampleHomeRecipes();
    setIsSaving(true);
    try {
      if (onAddRecipesBatch) {
        await onAddRecipesBatch(samples);
      } else {
        for (const s of samples) {
          await onAddRecipe(s.preset, s.items);
        }
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch {
      Alert.alert('エラー', 'サンプルレシピの追加に失敗しました。');
    } finally {
      setIsSaving(false);
    }
  };

  const handleAiDraft = async () => {
    const query = aiPromptText.trim() || formName.trim();
    if (!query) {
      Alert.alert('入力エラー', '料理名または材料メモを入力してからAI下書き生成を実行してください。');
      return;
    }
    setIsAiGenerating(true);
    try {
      const result = await analyzeRecipeText(query);
      setFormName(result.name);
      setFormServings(formatAmount(result.servings || 1));
      setFormCookingTime(String(result.cooking_time_minutes || 15));
      if (result.memo) setFormMemo(result.memo);
      if (result.items.length > 0) {
        setFormItems(
          result.items.map((it, idx) => ({
            name: it.name,
            item_category: it.item_category,
            base_amount: it.base_amount,
            unit: it.unit,
            calories: it.calories,
            protein: it.protein,
            fat: it.fat,
            carbs: it.carbs,
            sodium: it.sodium,
            fiber: it.fiber,
            sort_order: idx,
          }))
        );
      }
      if (result.steps.length > 0) {
        setFormSteps(result.steps);
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch (err: any) {
      Alert.alert('AI下書きエラー', err?.message || 'レシピの生成に失敗しました。');
    } finally {
      setIsAiGenerating(false);
    }
  };

  const openManualItemModal = (editIdx: number | null) => {
    setEditingItemIndex(editIdx);
    if (editIdx !== null && formItems[editIdx]) {
      const target = formItems[editIdx];
      setItemCategory(target.item_category === 'seasoning' ? 'seasoning' : 'ingredient');
      setItemName(target.name);
      setItemBaseAmount(formatAmount(target.base_amount ?? 1));
      setItemUnit(target.unit || 'g');
      setItemCal(String(target.calories ?? ''));
      setItemP(String(target.protein ?? ''));
      setItemF(String(target.fat ?? ''));
      setItemC(String(target.carbs ?? ''));
      setItemNa(String(target.sodium ?? ''));
      setItemFib(String(target.fiber ?? ''));
    } else {
      setItemCategory('ingredient');
      setItemName('');
      setItemBaseAmount('100');
      setItemUnit('g');
      setItemCal('');
      setItemP('');
      setItemF('');
      setItemC('');
      setItemNa('');
      setItemFib('');
    }
    setSubDialog('manual_item');
  };

  const handleSaveManualItem = () => {
    if (!itemName.trim()) {
      Alert.alert('入力エラー', '食材・調味料名を入力してください。');
      return;
    }
    const parsedBase = normalizeNumericInput(itemBaseAmount);
    const safeBase = parsedBase > 0 ? parsedBase : 1;

    const nextItem: Omit<MealPresetItem, 'id' | 'preset_id'> = {
      name: itemName.trim(),
      item_category: itemCategory,
      base_amount: safeBase,
      unit: itemUnit.trim() || 'g',
      calories: normalizeNumericInput(itemCal),
      protein: normalizeNumericInput(itemP),
      fat: normalizeNumericInput(itemF),
      carbs: normalizeNumericInput(itemC),
      sodium: normalizeNumericInput(itemNa),
      fiber: normalizeNumericInput(itemFib),
      sort_order: editingItemIndex !== null ? editingItemIndex : formItems.length,
    };

    if (editingItemIndex !== null) {
      setFormItems((prev) => prev.map((it, idx) => (idx === editingItemIndex ? nextItem : it)));
    } else {
      setFormItems((prev) => [...prev, nextItem]);
    }
    setEditingItemIndex(null);
    setSubDialog(null);
  };

  const handleAddFromCatalog = (tpl: CookingIngredientTemplate) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const newItem: Omit<MealPresetItem, 'id' | 'preset_id'> = {
      name: tpl.name,
      item_category: tpl.item_category,
      base_amount: tpl.base_amount,
      unit: tpl.unit,
      calories: tpl.calories,
      protein: tpl.protein,
      fat: tpl.fat,
      carbs: tpl.carbs,
      sodium: tpl.sodium,
      fiber: tpl.fiber,
      sort_order: formItems.length,
    };
    setFormItems((prev) => [...prev, newItem]);
    setCatalogAddedCount((prev) => ({
      ...prev,
      [tpl.id]: (prev[tpl.id] || 0) + 1,
    }));
  };

  const handleSelectFavorite = (fav: MealFavorite) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setFormItems((prev) => [
      ...prev,
      {
        name: fav.name,
        item_category: 'ingredient',
        base_amount: 1,
        unit: '人前',
        calories: fav.calories || 0,
        protein: fav.protein || 0,
        fat: fav.fat || 0,
        carbs: fav.carbs || 0,
        sodium: fav.sodium || 0,
        fiber: fav.fiber || 0,
        memo: fav.memo,
        sort_order: prev.length,
      },
    ]);
    setSubDialog(null);
  };

  const handleSelectHistory = (log: MealLog) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setFormItems((prev) => [
      ...prev,
      {
        name: log.name,
        item_category: 'ingredient',
        base_amount: 1,
        unit: '人前',
        calories: log.calories || 0,
        protein: log.protein || 0,
        fat: log.fat || 0,
        carbs: log.carbs || 0,
        sodium: log.sodium || 0,
        fiber: log.fiber || 0,
        memo: log.memo,
        sort_order: prev.length,
      },
    ]);
    setSubDialog(null);
  };

  const handleRemoveItem = (index: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setFormItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  // 手順操作
  const handleAddStep = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setFormSteps((prev) => [...prev, '']);
  };

  const handleChangeStep = (index: number, text: string) => {
    setFormSteps((prev) => prev.map((s, idx) => (idx === index ? text : s)));
  };

  const handleMoveStep = (index: number, dir: -1 | 1) => {
    const targetIdx = index + dir;
    if (targetIdx < 0 || targetIdx >= formSteps.length) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setFormSteps((prev) => {
      const next = [...prev];
      const tmp = next[index];
      next[index] = next[targetIdx];
      next[targetIdx] = tmp;
      return next;
    });
  };

  const handleRemoveStep = (index: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setFormSteps((prev) => {
      const next = prev.filter((_, idx) => idx !== index);
      return next.length > 0 ? next : [''];
    });
  };

  const handleApplyBulkSteps = () => {
    const lines = bulkStepsText
      .split(/\r?\n/)
      .map((l) => l.replace(/^\s*\d+[.)．、]\s*/, '').trim())
      .filter((l) => l.length > 0);
    if (lines.length === 0) {
      Alert.alert('入力エラー', '手順テキストを入力してください。');
      return;
    }
    setFormSteps(lines);
    setBulkStepsText('');
    setSubDialog(null);
  };

  const handleSaveRecipe = async () => {
    if (!formName.trim()) {
      Alert.alert('入力エラー', '自炊レシピ名を入力してください。');
      return;
    }
    if (formItems.length === 0) {
      Alert.alert('入力エラー', '食材または調味料を1品以上追加してください。');
      return;
    }

    setIsSaving(true);
    try {
      const parsedServings = normalizeNumericInput(formServings);
      const parsedTime = normalizeNumericInput(formCookingTime);
      const stepsJson = serializeRecipeSteps(formSteps);

      const presetData: Omit<MealPreset, 'id'> = {
        name: formName.trim(),
        meal_type: formMealType,
        preset_kind: 'recipe',
        servings: parsedServings > 0 ? parsedServings : 1,
        cooking_time_minutes: parsedTime > 0 ? Math.round(parsedTime) : null,
        memo: formMemo.trim() || undefined,
        recipe_steps: stepsJson,
        created_at: Date.now(),
      };

      if (editingRecipe === 'new') {
        await onAddRecipe(presetData, formItems);
      } else if (editingRecipe && typeof editingRecipe === 'object') {
        await onUpdateRecipe(editingRecipe.id, presetData, formItems);
      }
      setEditingRecipe(null);
    } catch {
      Alert.alert('エラー', 'レシピの保存に失敗しました。');
    } finally {
      setIsSaving(false);
    }
  };

  const handleMoveRecipe = async (index: number, dir: -1 | 1) => {
    const targetIdx = index + dir;
    if (targetIdx < 0 || targetIdx >= recipes.length) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const nextList = [...recipes];
    const tmp = nextList[index];
    nextList[index] = nextList[targetIdx];
    nextList[targetIdx] = tmp;

    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    await onUpdateOrder(nextList.map((r, idx) => ({ id: r.id, sort_order: idx })));
  };

  const filteredCatalog = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    return COOKING_INGREDIENT_CATALOG.filter((tpl) => {
      if (catalogGroup !== 'all' && tpl.group !== catalogGroup) return false;
      if (q && !tpl.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [catalogSearch, catalogGroup]);

  const formTotals = useMemo(() => {
    return calculateRecipeTotals(
      formItems.map((it, idx) => ({
        item: { ...it, id: idx, preset_id: 0 },
        actualAmount: it.base_amount ?? 1,
        included: true,
      })),
      1.0
    );
  }, [formItems]);

  const handleModalClose = () => {
    setEditingRecipe(null);
    setSubDialog(null);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={handleModalClose} transparent>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={handleModalClose} />
        <View style={styles.sheet}>
          {/* ヘッダー */}
          <View style={styles.header}>
            <View style={styles.headerTitleRow}>
              {editingRecipe !== null && (
                <TouchableOpacity
                  onPress={() => setEditingRecipe(null)}
                  style={styles.backBtn}
                  activeOpacity={0.7}
                >
                  <Ionicons name="arrow-back" size={20} color={colors.text} />
                </TouchableOpacity>
              )}
              <Text style={styles.title}>
                {editingRecipe === 'new'
                  ? '🍳 自炊レシピの新規作成'
                  : editingRecipe
                  ? '✏️ 自炊レシピの編集'
                  : '🍳 自炊レシピの管理'}
              </Text>
            </View>
            <TouchableOpacity onPress={handleModalClose} style={styles.closeBtn}>
              <Ionicons name="close" size={22} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          {editingRecipe !== null ? (
            <ScrollView
              style={styles.body}
              contentContainerStyle={styles.bodyContent}
              keyboardShouldPersistTaps="handled"
            >
              {/* AIレシピ下書き補助カード */}
              <View style={styles.aiBox}>
                <Text style={styles.aiBoxTitle}>✨ AIで材料・栄養・作り方を下書き入力（任意）</Text>
                <View style={styles.aiInputRow}>
                  <TextInput
                    style={styles.aiInput}
                    value={aiPromptText}
                    onChangeText={setAiPromptText}
                    placeholder="例: 鶏むね肉とキャベツの味噌炒め"
                    placeholderTextColor={colors.textMuted}
                  />
                  <TouchableOpacity
                    style={[styles.aiBtn, isAiGenerating && styles.disabledOpacity]}
                    onPress={handleAiDraft}
                    disabled={isAiGenerating}
                  >
                    {isAiGenerating ? (
                      <ActivityIndicator size="small" color="#ffffff" />
                    ) : (
                      <Text style={styles.aiBtnText}>AI生成</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </View>

              {/* 料理名 */}
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>
                  レシピ名 <Text style={styles.required}>*</Text>
                </Text>
                <TextInput
                  style={styles.textInput}
                  value={formName}
                  onChangeText={setFormName}
                  placeholder="例: 鶏むねとブロッコリーの塩麹炒め"
                  placeholderTextColor={colors.textMuted}
                />
              </View>

              {/* 標準の食事区分 */}
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>標準の食事区分</Text>
                <View style={styles.mealTypeRow}>
                  {MEAL_TYPES.map((t) => {
                    const active = formMealType === t.key;
                    return (
                      <TouchableOpacity
                        key={t.key}
                        style={[styles.mealTypeBtn, active && styles.mealTypeBtnActive]}
                        onPress={() => {
                          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                          setFormMealType(t.key);
                        }}
                      >
                        <Text
                          style={[styles.mealTypeBtnText, active && styles.mealTypeBtnTextActive]}
                        >
                          {t.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* 人前 & 調理時間 */}
              <View style={styles.twoColRow}>
                <View style={[styles.fieldGroup, { flex: 1 }]}>
                  <Text style={styles.fieldLabel}>基本分量（何食分・人前）</Text>
                  <TextInput
                    style={styles.textInput}
                    value={formServings}
                    onChangeText={setFormServings}
                    keyboardType="decimal-pad"
                    placeholder="1"
                    placeholderTextColor={colors.textMuted}
                  />
                  <View style={styles.servingsPresetRow}>
                    {[1, 2, 3, 4, 5, 6].map((n) => {
                      const active = Math.abs(normalizeNumericInput(formServings) - n) < 0.01;
                      return (
                        <TouchableOpacity
                          key={`srv-preset-${n}`}
                          style={[styles.servingsPresetChip, active && styles.servingsPresetChipActive]}
                          onPress={() => {
                            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                            setFormServings(String(n));
                          }}
                        >
                          <Text
                            style={[
                              styles.servingsPresetChipText,
                              active && styles.servingsPresetChipTextActive,
                            ]}
                          >
                            {n}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
                <View style={[styles.fieldGroup, { flex: 1 }]}>
                  <Text style={styles.fieldLabel}>調理時間目安（分）</Text>
                  <TextInput
                    style={styles.textInput}
                    value={formCookingTime}
                    onChangeText={setFormCookingTime}
                    keyboardType="numeric"
                    placeholder="15"
                    placeholderTextColor={colors.textMuted}
                  />
                </View>
              </View>

              {/* メモ */}
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>調理のコツ・メモ（任意）</Text>
                <TextInput
                  style={styles.textInput}
                  value={formMemo}
                  onChangeText={setFormMemo}
                  placeholder="例: 下味に10分置くと柔らかく仕上がります"
                  placeholderTextColor={colors.textMuted}
                />
              </View>

              {/* 食材・調味料セクション */}
              <View style={styles.sectionBox}>
                <View style={styles.sectionBoxHeader}>
                  <Text style={styles.sectionBoxTitle}>
                    🥗 食材・🧂 調味料 ({formItems.length}品)
                  </Text>
                  <Text style={styles.sectionTotalsText}>
                    {normalizeNumericInput(formServings) > 1
                      ? `全量 ${formTotals.calories} kcal（1食約 ${Math.round(
                          formTotals.calories / normalizeNumericInput(formServings)
                        )} kcal）`
                      : `基準計 ${formTotals.calories} kcal`}{' '}
                    (P:{formTotals.protein} F:{formTotals.fat} C:{formTotals.carbs})
                  </Text>
                </View>

                {formItems.length === 0 ? (
                  <View style={styles.emptyBox}>
                    <Text style={styles.emptyBoxText}>
                      下のボタンから食材や調味料を追加してください（タップで分量変更も可能）。
                    </Text>
                  </View>
                ) : (
                  <View style={styles.itemsListWrap}>
                    {formItems.map((item, idx) => {
                      const isSeasoning = item.item_category === 'seasoning';
                      return (
                        <View key={`rec-item-${idx}`} style={styles.formItemRow}>
                          <TouchableOpacity
                            style={{ flex: 1 }}
                            onPress={() => openManualItemModal(idx)}
                            activeOpacity={0.7}
                          >
                            <View style={styles.formItemTitleLine}>
                              <View
                                style={[
                                  styles.categoryTag,
                                  isSeasoning ? styles.seasoningTag : styles.ingredientTag,
                                ]}
                              >
                                <Text style={styles.categoryTagText}>
                                  {isSeasoning ? '調味料' : '食材'}
                                </Text>
                              </View>
                              <Text style={styles.formItemName} numberOfLines={1}>
                                {item.name}
                              </Text>
                              <Text style={styles.formItemAmount}>
                                {formatAmount(item.base_amount ?? 1)}
                                {item.unit || 'g'}
                              </Text>
                            </View>
                            <Text style={styles.formItemMeta}>
                              {Math.round(item.calories || 0)} kcal | P:{(item.protein || 0).toFixed(1)}g F:{(item.fat || 0).toFixed(1)}g C:{(item.carbs || 0).toFixed(1)}g
                            </Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={styles.iconActionBtn}
                            onPress={() => openManualItemModal(idx)}
                          >
                            <Ionicons name="pencil-outline" size={16} color="#3b82f6" />
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.iconActionBtn}
                            onPress={() => handleRemoveItem(idx)}
                          >
                            <Ionicons name="trash-outline" size={16} color="#ef4444" />
                          </TouchableOpacity>
                        </View>
                      );
                    })}
                  </View>
                )}

                <View style={styles.addBtnGrid}>
                  <TouchableOpacity
                    style={[styles.addBtnHalf, { backgroundColor: '#d97706' }]}
                    onPress={() => {
                      setCatalogAddedCount({});
                      setCatalogSearch('');
                      setSubDialog('catalog_select');
                    }}
                  >
                    <Ionicons name="restaurant-outline" size={15} color="#ffffff" />
                    <Text style={styles.addBtnText}>定番食材・調味料</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.addBtnHalf, { backgroundColor: '#059669' }]}
                    onPress={() => openManualItemModal(null)}
                  >
                    <Ionicons name="add-circle-outline" size={15} color="#ffffff" />
                    <Text style={styles.addBtnText}>手動で追加</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.addBtnHalf, { backgroundColor: '#0284c7' }]}
                    onPress={() => setSubDialog('favorite_select')}
                  >
                    <Ionicons name="star" size={14} color="#ffffff" />
                    <Text style={styles.addBtnText}>お気に入りから</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.addBtnHalf, { backgroundColor: '#4f46e5' }]}
                    onPress={() => setSubDialog('history_select')}
                  >
                    <Ionicons name="time-outline" size={15} color="#ffffff" />
                    <Text style={styles.addBtnText}>履歴から</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* 作り方手順セクション */}
              <View style={styles.sectionBox}>
                <View style={styles.sectionBoxHeader}>
                  <Text style={styles.sectionBoxTitle}>
                    📖 作り方手順 ({formSteps.filter((s) => s.trim()).length}工程)
                  </Text>
                  <TouchableOpacity
                    style={styles.bulkStepBtn}
                    onPress={() => {
                      setBulkStepsText(formSteps.filter((s) => s.trim()).join('\n'));
                      setSubDialog('bulk_steps');
                    }}
                  >
                    <Ionicons name="clipboard-outline" size={13} color="#38bdf8" />
                    <Text style={styles.bulkStepBtnText}>まとめて貼り付け</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.stepsEditList}>
                  {formSteps.map((stepText, idx) => (
                    <View key={`edit-step-${idx}`} style={styles.stepEditRow}>
                      <View style={styles.stepNumCircle}>
                        <Text style={styles.stepNumCircleText}>{idx + 1}</Text>
                      </View>
                      <TextInput
                        style={styles.stepEditInput}
                        value={stepText}
                        onChangeText={(txt) => handleChangeStep(idx, txt)}
                        placeholder={`手順 ${idx + 1} を入力...`}
                        placeholderTextColor={colors.textMuted}
                        multiline
                      />
                      <View style={styles.stepSideBtns}>
                        <TouchableOpacity
                          style={[styles.stepMiniBtn, idx === 0 && styles.disabledOpacity]}
                          onPress={() => handleMoveStep(idx, -1)}
                          disabled={idx === 0}
                        >
                          <Ionicons name="chevron-up" size={14} color={colors.text} />
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[
                            styles.stepMiniBtn,
                            idx === formSteps.length - 1 && styles.disabledOpacity,
                          ]}
                          onPress={() => handleMoveStep(idx, 1)}
                          disabled={idx === formSteps.length - 1}
                        >
                          <Ionicons name="chevron-down" size={14} color={colors.text} />
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.stepMiniBtn}
                          onPress={() => handleRemoveStep(idx)}
                        >
                          <Ionicons name="trash-outline" size={14} color="#ef4444" />
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))}
                </View>

                <TouchableOpacity style={styles.addStepBtn} onPress={handleAddStep}>
                  <Ionicons name="add" size={16} color="#f59e0b" />
                  <Text style={styles.addStepBtnText}>手順を追加</Text>
                </TouchableOpacity>
              </View>

              {/* 保存ボタン */}
              <View style={styles.formActions}>
                <TouchableOpacity
                  style={styles.cancelBtn}
                  onPress={() => setEditingRecipe(null)}
                  disabled={isSaving}
                >
                  <Text style={styles.cancelBtnText}>キャンセル</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.saveBtn, isSaving && styles.disabledOpacity]}
                  onPress={handleSaveRecipe}
                  disabled={isSaving}
                >
                  <Text style={styles.saveBtnText}>
                    {isSaving ? '保存中...' : 'レシピを保存'}
                  </Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          ) : (
            /* 一覧表示 */
            <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
              <TouchableOpacity
                style={styles.newBtn}
                onPress={startNewRecipe}
                activeOpacity={0.8}
              >
                <Ionicons name="add-circle" size={20} color="#ffffff" />
                <Text style={styles.newBtnText}>＋ 新しい自炊レシピを作成</Text>
              </TouchableOpacity>

              {onOpenExternalAiSync && (
                <TouchableOpacity
                  style={styles.externalAiBtn}
                  onPress={onOpenExternalAiSync}
                  activeOpacity={0.8}
                >
                  <Ionicons name="sparkles-outline" size={18} color={colors.primary} />
                  <Text style={styles.externalAiBtnText}>
                    外部AIと共有・提案を読み込む
                  </Text>
                  <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
                </TouchableOpacity>
              )}

              {recipes.length === 0 ? (
                <View style={styles.emptyList}>
                  <Ionicons
                    name="flame-outline"
                    size={42}
                    color="#f59e0b"
                    style={{ marginBottom: 10 }}
                  />
                  <Text style={styles.emptyTitle}>自炊レシピがありません</Text>
                  <Text style={styles.emptySubtitle}>
                    よく作る料理の食材・調味料・作り方を登録すると、{'\n'}
                    作るたびに分量を調整して記録でき、手順もすぐ確認できます。
                  </Text>
                  <TouchableOpacity
                    style={[styles.sampleImportBtn, isSaving && styles.disabledOpacity]}
                    onPress={handleImportSamples}
                    disabled={isSaving}
                  >
                    <Ionicons name="sparkles" size={16} color="#ffffff" />
                    <Text style={styles.sampleImportBtnText}>
                      {isSaving ? '追加中...' : 'サンプル自炊レシピ（3品）を追加して試す'}
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : (
                recipes.map((recipe, index) => {
                  const totals = calculateRecipeTotals(
                    recipe.items.map((item) => ({
                      item,
                      actualAmount: item.base_amount ?? 1,
                      included: true,
                    })),
                    1.0
                  );
                  const stepCount = parseRecipeSteps(recipe.recipe_steps).length;

                  return (
                    <View key={`recipe-card-${recipe.id}`} style={styles.recipeCard}>
                      <View style={styles.recipeCardHeader}>
                        <View style={{ flex: 1 }}>
                          <View style={styles.badgeRow}>
                            {recipe.meal_type && (
                              <View style={styles.typeBadge}>
                                <Text style={styles.typeBadgeText}>
                                  {MEAL_TYPES.find((t) => t.key === recipe.meal_type)?.label ||
                                    recipe.meal_type}
                                </Text>
                              </View>
                            )}
                            {Boolean(recipe.cooking_time_minutes) && (
                              <View style={styles.timeBadge}>
                                <Text style={styles.timeBadgeText}>
                                  ⏱ {recipe.cooking_time_minutes}分
                                </Text>
                              </View>
                            )}
                            {Boolean(recipe.servings && recipe.servings > 1) && (
                              <View style={styles.servingsBadge}>
                                <Text style={styles.servingsBadgeText}>
                                  🍽 {formatAmount(recipe.servings!)}食分
                                </Text>
                              </View>
                            )}
                            <View style={styles.stepsBadge}>
                              <Text style={styles.stepsBadgeText}>📖 {stepCount}工程</Text>
                            </View>
                          </View>
                          <Text style={styles.recipeName}>{recipe.name}</Text>
                        </View>

                        <View style={styles.orderBtns}>
                          <TouchableOpacity
                            style={[styles.orderBtn, index === 0 && styles.orderBtnDisabled]}
                            onPress={() => handleMoveRecipe(index, -1)}
                            disabled={index === 0}
                          >
                            <Ionicons
                              name="chevron-up"
                              size={16}
                              color={index === 0 ? colors.textMuted : colors.text}
                            />
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={[
                              styles.orderBtn,
                              index === recipes.length - 1 && styles.orderBtnDisabled,
                            ]}
                            onPress={() => handleMoveRecipe(index, 1)}
                            disabled={index === recipes.length - 1}
                          >
                            <Ionicons
                              name="chevron-down"
                              size={16}
                              color={
                                index === recipes.length - 1 ? colors.textMuted : colors.text
                              }
                            />
                          </TouchableOpacity>
                        </View>
                      </View>

                      <View style={styles.recipePreviewBox}>
                        <Text style={styles.recipePreviewText} numberOfLines={2}>
                          {recipe.items.length}種:{' '}
                          {recipe.items
                            .map((i) => `${i.name}(${formatAmount(i.base_amount ?? 1)}${i.unit || ''})`)
                            .join(', ')}
                        </Text>
                      </View>

                      <View style={styles.recipeCardFooter}>
                        <Text style={styles.recipeTotalCal}>
                          {recipe.servings && recipe.servings > 1
                            ? `全量 ${totals.calories} kcal（1食約 ${Math.round(
                                totals.calories / recipe.servings
                              )} kcal）`
                            : `基準 ${totals.calories} kcal`}
                        </Text>
                        <View style={styles.cardActions}>
                          <TouchableOpacity
                            style={styles.actionBtn}
                            onPress={() => startEditRecipe(recipe)}
                          >
                            <Ionicons name="pencil" size={13} color="#3b82f6" />
                            <Text style={styles.actionBtnText}>編集</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={[styles.actionBtn, styles.deleteBtn]}
                            onPress={() => setDeletingId(recipe.id)}
                          >
                            <Ionicons name="trash" size={13} color="#ef4444" />
                            <Text style={styles.deleteBtnText}>削除</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    </View>
                  );
                })
              )}
            </ScrollView>
          )}

          {/* サブダイアログ：定番食材・調味料カタログ */}
          {subDialog === 'catalog_select' && (
            <Modal transparent animationType="fade" visible onRequestClose={() => setSubDialog(null)}>
              <View style={styles.subModalOverlay}>
                <Pressable style={StyleSheet.absoluteFill} onPress={() => setSubDialog(null)} />
                <View style={styles.subModalBoxLarge}>
                  <View style={styles.subHeaderRow}>
                    <Text style={styles.subModalTitle}>🧂 定番食材・調味料から追加</Text>
                    <TouchableOpacity onPress={() => setSubDialog(null)}>
                      <Ionicons name="close" size={22} color={colors.textMuted} />
                    </TouchableOpacity>
                  </View>

                  <View style={styles.searchBar}>
                    <Ionicons name="search" size={16} color={colors.textMuted} />
                    <TextInput
                      style={styles.searchInput}
                      value={catalogSearch}
                      onChangeText={setCatalogSearch}
                      placeholder="食材・調味料を検索..."
                      placeholderTextColor={colors.textMuted}
                    />
                  </View>

                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={styles.catFilterScroll}
                    contentContainerStyle={{ gap: 6 }}
                  >
                    {INGREDIENT_GROUP_LABELS.map((grp) => {
                      const active = catalogGroup === grp.key;
                      return (
                        <TouchableOpacity
                          key={grp.key}
                          style={[styles.catChip, active && styles.catChipActive]}
                          onPress={() => setCatalogGroup(grp.key)}
                        >
                          <Text style={[styles.catChipText, active && styles.catChipTextActive]}>
                            {grp.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>

                  <ScrollView style={{ maxHeight: 310 }} keyboardShouldPersistTaps="handled">
                    {filteredCatalog.map((tpl) => {
                      const addedCnt = catalogAddedCount[tpl.id] || 0;
                      return (
                        <TouchableOpacity
                          key={tpl.id}
                          style={styles.subSelectItemRow}
                          onPress={() => handleAddFromCatalog(tpl)}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={styles.subSelectName}>
                              {tpl.name} ({formatAmount(tpl.base_amount)}
                              {tpl.unit})
                            </Text>
                            <Text style={styles.subSelectMeta}>
                              {tpl.calories} kcal | P:{tpl.protein}g F:{tpl.fat}g C:{tpl.carbs}g 塩:{tpl.sodium}g
                            </Text>
                          </View>
                          {addedCnt > 0 && (
                            <View style={styles.addedBadge}>
                              <Text style={styles.addedBadgeText}>+{addedCnt}</Text>
                            </View>
                          )}
                          <Ionicons name="add-circle" size={24} color="#f59e0b" />
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>

                  <View style={styles.subModalBtnRow}>
                    <TouchableOpacity style={styles.subAddBtn} onPress={() => setSubDialog(null)}>
                      <Text style={styles.subAddBtnText}>完了して戻る</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            </Modal>
          )}

          {/* サブダイアログ：手動アイテム追加・編集 */}
          {subDialog === 'manual_item' && (
            <Modal transparent animationType="fade" visible onRequestClose={() => setSubDialog(null)}>
              <View style={styles.subModalOverlay}>
                <Pressable style={StyleSheet.absoluteFill} onPress={() => setSubDialog(null)} />
                <View style={styles.subModalBox}>
                  <Text style={styles.subModalTitle}>
                    {editingItemIndex !== null ? '✏️ 食材・調味料を編集' : '🥗 食材・調味料を追加'}
                  </Text>
                  <ScrollView style={{ maxHeight: 400 }} keyboardShouldPersistTaps="handled">
                    <View style={styles.catToggleRow}>
                      <TouchableOpacity
                        style={[
                          styles.catToggleBtn,
                          itemCategory === 'ingredient' && styles.catToggleBtnActive,
                        ]}
                        onPress={() => setItemCategory('ingredient')}
                      >
                        <Text
                          style={[
                            styles.catToggleText,
                            itemCategory === 'ingredient' && styles.catToggleTextActive,
                          ]}
                        >
                          🥗 食材
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[
                          styles.catToggleBtn,
                          itemCategory === 'seasoning' && styles.catToggleBtnActive,
                        ]}
                        onPress={() => setItemCategory('seasoning')}
                      >
                        <Text
                          style={[
                            styles.catToggleText,
                            itemCategory === 'seasoning' && styles.catToggleTextActive,
                          ]}
                        >
                          🧂 調味料
                        </Text>
                      </TouchableOpacity>
                    </View>

                    <TextInput
                      style={styles.subModalInput}
                      placeholder="名称 (例: 鶏むね肉、醤油)"
                      placeholderTextColor={colors.textMuted}
                      value={itemName}
                      onChangeText={setItemName}
                    />

                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      <TextInput
                        style={[styles.subModalInput, { flex: 1 }]}
                        placeholder="基準量 (例: 100)"
                        placeholderTextColor={colors.textMuted}
                        keyboardType="decimal-pad"
                        value={itemBaseAmount}
                        onChangeText={setItemBaseAmount}
                      />
                      <TextInput
                        style={[styles.subModalInput, { flex: 1 }]}
                        placeholder="単位 (g, 大さじ等)"
                        placeholderTextColor={colors.textMuted}
                        value={itemUnit}
                        onChangeText={setItemUnit}
                      />
                    </View>

                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      style={{ marginBottom: 8 }}
                      contentContainerStyle={{ gap: 6 }}
                    >
                      {COOKING_UNITS.map((u) => (
                        <TouchableOpacity
                          key={u}
                          style={[styles.unitPill, itemUnit === u && styles.unitPillActive]}
                          onPress={() => setItemUnit(u)}
                        >
                          <Text
                            style={[styles.unitPillText, itemUnit === u && styles.unitPillTextActive]}
                          >
                            {u}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>

                    <Text style={styles.subHintLabel}>
                      上記「{itemBaseAmount || '1'} {itemUnit || ''}」あたりの栄養素
                    </Text>

                    <TextInput
                      style={styles.subModalInput}
                      placeholder="カロリー (kcal)"
                      placeholderTextColor={colors.textMuted}
                      keyboardType="decimal-pad"
                      value={itemCal}
                      onChangeText={setItemCal}
                    />
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      <TextInput
                        style={[styles.subModalInput, { flex: 1 }]}
                        placeholder="P (g)"
                        placeholderTextColor={colors.textMuted}
                        keyboardType="decimal-pad"
                        value={itemP}
                        onChangeText={setItemP}
                      />
                      <TextInput
                        style={[styles.subModalInput, { flex: 1 }]}
                        placeholder="F (g)"
                        placeholderTextColor={colors.textMuted}
                        keyboardType="decimal-pad"
                        value={itemF}
                        onChangeText={setItemF}
                      />
                      <TextInput
                        style={[styles.subModalInput, { flex: 1 }]}
                        placeholder="C (g)"
                        placeholderTextColor={colors.textMuted}
                        keyboardType="decimal-pad"
                        value={itemC}
                        onChangeText={setItemC}
                      />
                    </View>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      <TextInput
                        style={[styles.subModalInput, { flex: 1 }]}
                        placeholder="塩分 (g)"
                        placeholderTextColor={colors.textMuted}
                        keyboardType="decimal-pad"
                        value={itemNa}
                        onChangeText={setItemNa}
                      />
                      <TextInput
                        style={[styles.subModalInput, { flex: 1 }]}
                        placeholder="食物繊維 (g)"
                        placeholderTextColor={colors.textMuted}
                        keyboardType="decimal-pad"
                        value={itemFib}
                        onChangeText={setItemFib}
                      />
                    </View>
                  </ScrollView>
                  <View style={styles.subModalBtnRow}>
                    <TouchableOpacity
                      style={styles.subCancelBtn}
                      onPress={() => {
                        setEditingItemIndex(null);
                        setSubDialog(null);
                      }}
                    >
                      <Text style={styles.subCancelBtnText}>キャンセル</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.subAddBtn} onPress={handleSaveManualItem}>
                      <Text style={styles.subAddBtnText}>
                        {editingItemIndex !== null ? '更新する' : '追加する'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            </Modal>
          )}

          {/* サブダイアログ：お気に入りから選択 */}
          {subDialog === 'favorite_select' && (
            <Modal transparent animationType="fade" visible onRequestClose={() => setSubDialog(null)}>
              <View style={styles.subModalOverlay}>
                <Pressable style={StyleSheet.absoluteFill} onPress={() => setSubDialog(null)} />
                <View style={styles.subModalBox}>
                  <Text style={styles.subModalTitle}>⭐ お気に入り食品から追加</Text>
                  {favorites.length === 0 ? (
                    <Text style={styles.subModalEmptyText}>お気に入りに登録された食品がありません。</Text>
                  ) : (
                    <ScrollView style={{ maxHeight: 320 }}>
                      {favorites.map((fav) => (
                        <TouchableOpacity
                          key={`rec-fav-${fav.id}`}
                          style={styles.subSelectItemRow}
                          onPress={() => handleSelectFavorite(fav)}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={styles.subSelectName}>{fav.name}</Text>
                            <Text style={styles.subSelectMeta}>
                              {Math.round(fav.calories)} kcal | P:{fav.protein}g F:{fav.fat}g C:{fav.carbs}g
                            </Text>
                          </View>
                          <Ionicons name="add-circle" size={22} color="#f59e0b" />
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  )}
                  <View style={styles.subModalBtnRow}>
                    <TouchableOpacity style={styles.subCancelBtn} onPress={() => setSubDialog(null)}>
                      <Text style={styles.subCancelBtnText}>閉じる</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            </Modal>
          )}

          {/* サブダイアログ：履歴から選択 */}
          {subDialog === 'history_select' && (
            <Modal transparent animationType="fade" visible onRequestClose={() => setSubDialog(null)}>
              <View style={styles.subModalOverlay}>
                <Pressable style={StyleSheet.absoluteFill} onPress={() => setSubDialog(null)} />
                <View style={styles.subModalBox}>
                  <Text style={styles.subModalTitle}>📋 食事履歴から追加</Text>
                  {historyLogs.length === 0 ? (
                    <Text style={styles.subModalEmptyText}>過去の食事履歴がありません。</Text>
                  ) : (
                    <ScrollView style={{ maxHeight: 320 }}>
                      {historyLogs.slice(0, 30).map((log) => (
                        <TouchableOpacity
                          key={`rec-hist-${log.id}`}
                          style={styles.subSelectItemRow}
                          onPress={() => handleSelectHistory(log)}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={styles.subSelectName}>{log.name}</Text>
                            <Text style={styles.subSelectMeta}>
                              {log.date} | {Math.round(log.calories)} kcal | P:{log.protein}g
                            </Text>
                          </View>
                          <Ionicons name="add-circle" size={22} color="#f59e0b" />
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  )}
                  <View style={styles.subModalBtnRow}>
                    <TouchableOpacity style={styles.subCancelBtn} onPress={() => setSubDialog(null)}>
                      <Text style={styles.subCancelBtnText}>閉じる</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            </Modal>
          )}

          {/* サブダイアログ：手順まとめて貼り付け */}
          {subDialog === 'bulk_steps' && (
            <Modal transparent animationType="fade" visible onRequestClose={() => setSubDialog(null)}>
              <View style={styles.subModalOverlay}>
                <Pressable style={StyleSheet.absoluteFill} onPress={() => setSubDialog(null)} />
                <View style={styles.subModalBox}>
                  <Text style={styles.subModalTitle}>📋 作り方手順をまとめて貼り付け</Text>
                  <Text style={styles.subHintLabel}>
                    1行ごとに1つの手順として登録されます（先頭の番号は自動除去されます）。
                  </Text>
                  <TextInput
                    style={[styles.subModalInput, { minHeight: 150, textAlignVertical: 'top' }]}
                    value={bulkStepsText}
                    onChangeText={setBulkStepsText}
                    multiline
                    placeholder={'1. 鶏肉を一口大に切る\n2. フライパンで焼く\n3. 調味料を加えて絡める'}
                    placeholderTextColor={colors.textMuted}
                  />
                  <View style={styles.subModalBtnRow}>
                    <TouchableOpacity style={styles.subCancelBtn} onPress={() => setSubDialog(null)}>
                      <Text style={styles.subCancelBtnText}>キャンセル</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.subAddBtn} onPress={handleApplyBulkSteps}>
                      <Text style={styles.subAddBtnText}>手順に反映する</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            </Modal>
          )}

          <ConfirmModal
            visible={deletingId !== null}
            title="自炊レシピの削除"
            message="この自炊レシピを削除しますか？\n（過去に記録した食事ログは削除されません）"
            confirmText="削除"
            type="danger"
            onConfirm={async () => {
              if (deletingId !== null) {
                await onDeleteRecipe(deletingId);
                setDeletingId(null);
              }
            }}
            onCancel={() => setDeletingId(null)}
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const createStyles = (colors: ReturnType<typeof useAppTheme>['colors']) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: 'rgba(0, 0, 0, 0.78)',
      justifyContent: 'flex-end',
    },
    sheet: {
      backgroundColor: colors.card,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      borderTopWidth: 1,
      borderColor: colors.border,
      maxHeight: '92%',
      paddingBottom: Platform.OS === 'ios' ? 34 : 20,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingVertical: 14,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    headerTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flex: 1,
    },
    backBtn: {
      width: 44,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
      marginLeft: -8,
      marginRight: 2,
    },
    title: {
      fontSize: 16,
      fontWeight: 'bold',
      color: colors.text,
    },
    closeBtn: {
      width: 44,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: -8,
    },
    body: {
      flexGrow: 0,
    },
    bodyContent: {
      padding: 16,
      paddingBottom: 28,
    },
    newBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: '#d97706',
      minHeight: 48,
      borderRadius: 12,
      paddingVertical: 13,
      marginBottom: 16,
      gap: 8,
    },
    newBtnText: {
      color: '#ffffff',
      fontSize: 14,
      fontWeight: 'bold',
    },
    externalAiBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      minHeight: 44,
      borderRadius: 10,
      paddingHorizontal: 14,
      paddingVertical: 10,
      marginBottom: 16,
      gap: 8,
    },
    externalAiBtnText: {
      flex: 1,
      color: colors.text,
      fontSize: 13,
      fontWeight: '600',
    },
    emptyList: {
      alignItems: 'center',
      paddingVertical: 32,
      gap: 6,
    },
    emptyTitle: {
      fontSize: 15,
      fontWeight: 'bold',
      color: colors.text,
    },
    emptySubtitle: {
      fontSize: 12,
      color: colors.textMuted,
      textAlign: 'center',
      lineHeight: 18,
      marginBottom: 10,
    },
    sampleImportBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: '#0284c7',
      borderRadius: 10,
      paddingHorizontal: 14,
      paddingVertical: 11,
      minHeight: 44,
    },
    sampleImportBtnText: {
      color: '#ffffff',
      fontSize: 13,
      fontWeight: 'bold',
    },
    recipeCard: {
      backgroundColor: colors.background,
      borderRadius: 12,
      padding: 14,
      marginBottom: 12,
      borderWidth: 1,
      borderColor: colors.border,
    },
    recipeCardHeader: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
    },
    badgeRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
      marginBottom: 6,
    },
    typeBadge: {
      backgroundColor: '#0284c7',
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 4,
    },
    typeBadgeText: {
      color: '#ffffff',
      fontSize: 11,
      fontWeight: 'bold',
    },
    timeBadge: {
      backgroundColor: '#d97706',
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 4,
    },
    timeBadgeText: {
      color: '#ffffff',
      fontSize: 11,
      fontWeight: 'bold',
    },
    stepsBadge: {
      backgroundColor: '#3730a3',
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 4,
    },
    stepsBadgeText: {
      color: '#ffffff',
      fontSize: 11,
      fontWeight: 'bold',
    },
    servingsBadge: {
      backgroundColor: '#047857',
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 4,
    },
    servingsBadgeText: {
      color: '#ffffff',
      fontSize: 11,
      fontWeight: 'bold',
    },
    servingsPresetRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 4,
      marginTop: 6,
    },
    servingsPresetChip: {
      minWidth: 28,
      minHeight: 28,
      paddingHorizontal: 7,
      borderRadius: 6,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    servingsPresetChipActive: {
      backgroundColor: '#f59e0b22',
      borderColor: '#f59e0b',
    },
    servingsPresetChipText: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textMuted,
    },
    servingsPresetChipTextActive: {
      color: '#f59e0b',
      fontWeight: 'bold',
    },
    recipeName: {
      fontSize: 15,
      fontWeight: 'bold',
      color: colors.text,
      marginBottom: 6,
    },
    orderBtns: {
      flexDirection: 'column',
      gap: 4,
    },
    orderBtn: {
      padding: 4,
      borderRadius: 6,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
    },
    orderBtnDisabled: {
      opacity: 0.3,
    },
    recipePreviewBox: {
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      padding: 8,
      marginVertical: 6,
    },
    recipePreviewText: {
      fontSize: 12,
      color: colors.textMuted,
      lineHeight: 17,
    },
    recipeCardFooter: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 4,
    },
    recipeTotalCal: {
      fontSize: 13,
      fontWeight: 'bold',
      color: '#f59e0b',
    },
    cardActions: {
      flexDirection: 'row',
      gap: 8,
    },
    actionBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      minHeight: 34,
      paddingVertical: 5,
      paddingHorizontal: 10,
      borderRadius: 6,
      backgroundColor: '#3b82f61a',
    },
    actionBtnText: {
      fontSize: 12,
      color: '#3b82f6',
      fontWeight: '600',
    },
    deleteBtn: {
      backgroundColor: '#ef44441a',
    },
    deleteBtnText: {
      fontSize: 12,
      color: '#ef4444',
      fontWeight: '600',
    },
    aiBox: {
      backgroundColor: '#0284c714',
      borderColor: '#0284c755',
      borderWidth: 1,
      borderRadius: 12,
      padding: 12,
      marginBottom: 16,
    },
    aiBoxTitle: {
      fontSize: 12,
      fontWeight: '700',
      color: '#38bdf8',
      marginBottom: 8,
    },
    aiInputRow: {
      flexDirection: 'row',
      gap: 8,
    },
    aiInput: {
      flex: 1,
      backgroundColor: colors.background,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.border,
      color: colors.text,
      fontSize: 13,
      paddingHorizontal: 10,
      paddingVertical: 8,
    },
    aiBtn: {
      backgroundColor: '#0284c7',
      borderRadius: 8,
      paddingHorizontal: 14,
      minHeight: 40,
      alignItems: 'center',
      justifyContent: 'center',
    },
    aiBtnText: {
      color: '#ffffff',
      fontSize: 12,
      fontWeight: 'bold',
    },
    fieldGroup: {
      marginBottom: 14,
    },
    twoColRow: {
      flexDirection: 'row',
      gap: 10,
    },
    fieldLabel: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textMuted,
      marginBottom: 6,
    },
    required: {
      color: '#ef4444',
    },
    textInput: {
      backgroundColor: colors.background,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 10,
      color: colors.text,
      fontSize: 14,
      borderWidth: 1,
      borderColor: colors.border,
    },
    mealTypeRow: {
      flexDirection: 'row',
      gap: 6,
    },
    mealTypeBtn: {
      flex: 1,
      paddingVertical: 8,
      borderRadius: 8,
      backgroundColor: colors.background,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: colors.border,
    },
    mealTypeBtnActive: {
      backgroundColor: '#f59e0b22',
      borderColor: '#f59e0b',
    },
    mealTypeBtnText: {
      fontSize: 12,
      color: colors.textMuted,
      fontWeight: '600',
    },
    mealTypeBtnTextActive: {
      color: '#f59e0b',
      fontWeight: 'bold',
    },
    sectionBox: {
      backgroundColor: colors.background,
      borderRadius: 12,
      padding: 12,
      marginBottom: 16,
      borderWidth: 1,
      borderColor: colors.border,
    },
    sectionBoxHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      flexWrap: 'wrap',
      gap: 6,
      marginBottom: 8,
    },
    sectionBoxTitle: {
      fontSize: 13,
      fontWeight: 'bold',
      color: colors.text,
    },
    sectionTotalsText: {
      fontSize: 11,
      color: '#f59e0b',
      fontWeight: 'bold',
    },
    emptyBox: {
      paddingVertical: 18,
      alignItems: 'center',
    },
    emptyBoxText: {
      fontSize: 12,
      color: colors.textMuted,
      textAlign: 'center',
    },
    itemsListWrap: {
      marginBottom: 8,
    },
    formItemRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 9,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      gap: 6,
    },
    formItemTitleLine: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    categoryTag: {
      borderRadius: 4,
      paddingHorizontal: 5,
      paddingVertical: 1,
    },
    ingredientTag: {
      backgroundColor: '#05966933',
    },
    seasoningTag: {
      backgroundColor: '#f59e0b33',
    },
    categoryTagText: {
      fontSize: 10,
      fontWeight: '700',
      color: colors.text,
    },
    formItemName: {
      flex: 1,
      fontSize: 13,
      fontWeight: '600',
      color: colors.text,
    },
    formItemAmount: {
      fontSize: 12,
      fontWeight: 'bold',
      color: '#f59e0b',
    },
    formItemMeta: {
      fontSize: 11,
      color: colors.textMuted,
      marginTop: 3,
    },
    iconActionBtn: {
      padding: 6,
      minWidth: 32,
      minHeight: 32,
      alignItems: 'center',
      justifyContent: 'center',
    },
    addBtnGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginTop: 6,
    },
    addBtnHalf: {
      width: '48%',
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      minHeight: 42,
      borderRadius: 8,
      paddingHorizontal: 8,
    },
    addBtnText: {
      color: '#ffffff',
      fontSize: 12,
      fontWeight: 'bold',
    },
    bulkStepBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: '#38bdf81a',
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 6,
    },
    bulkStepBtnText: {
      fontSize: 11,
      fontWeight: '700',
      color: '#38bdf8',
    },
    stepsEditList: {
      gap: 8,
      marginBottom: 10,
    },
    stepEditRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 8,
      backgroundColor: colors.card,
      borderRadius: 10,
      padding: 8,
      borderWidth: 1,
      borderColor: colors.border,
    },
    stepNumCircle: {
      width: 24,
      height: 24,
      borderRadius: 12,
      backgroundColor: '#f59e0b',
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 6,
    },
    stepNumCircleText: {
      color: '#ffffff',
      fontSize: 12,
      fontWeight: 'bold',
    },
    stepEditInput: {
      flex: 1,
      color: colors.text,
      fontSize: 13,
      minHeight: 40,
      paddingVertical: 6,
      textAlignVertical: 'top',
    },
    stepSideBtns: {
      flexDirection: 'column',
      gap: 4,
    },
    stepMiniBtn: {
      width: 28,
      height: 26,
      borderRadius: 6,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    addStepBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
      minHeight: 40,
      borderRadius: 8,
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: '#f59e0b88',
      backgroundColor: '#f59e0b10',
    },
    addStepBtnText: {
      fontSize: 12,
      fontWeight: '700',
      color: '#f59e0b',
    },
    formActions: {
      flexDirection: 'row',
      gap: 10,
      marginTop: 6,
    },
    cancelBtn: {
      flex: 1,
      minHeight: 48,
      borderRadius: 12,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    cancelBtnText: {
      color: colors.textMuted,
      fontSize: 14,
      fontWeight: '600',
    },
    saveBtn: {
      flex: 2,
      minHeight: 48,
      borderRadius: 12,
      backgroundColor: '#d97706',
      alignItems: 'center',
      justifyContent: 'center',
    },
    saveBtnText: {
      color: '#ffffff',
      fontSize: 14,
      fontWeight: 'bold',
    },
    disabledOpacity: {
      opacity: 0.45,
    },
    subModalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.72)',
      justifyContent: 'center',
      padding: 16,
    },
    subModalBox: {
      backgroundColor: colors.card,
      borderRadius: 14,
      padding: 16,
      borderWidth: 1,
      borderColor: colors.border,
    },
    subModalBoxLarge: {
      backgroundColor: colors.card,
      borderRadius: 14,
      padding: 16,
      borderWidth: 1,
      borderColor: colors.border,
      maxHeight: '85%',
    },
    subHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 10,
    },
    subModalTitle: {
      fontSize: 15,
      fontWeight: 'bold',
      color: colors.text,
      marginBottom: 10,
    },
    subModalEmptyText: {
      color: colors.textMuted,
      fontSize: 13,
      paddingVertical: 20,
      textAlign: 'center',
    },
    searchBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: colors.background,
      borderRadius: 10,
      paddingHorizontal: 10,
      height: 40,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: 10,
    },
    searchInput: {
      flex: 1,
      color: colors.text,
      fontSize: 13,
      padding: 0,
    },
    catFilterScroll: {
      flexGrow: 0,
      marginBottom: 10,
    },
    catChip: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 8,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
    },
    catChipActive: {
      backgroundColor: '#f59e0b22',
      borderColor: '#f59e0b',
    },
    catChipText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textMuted,
    },
    catChipTextActive: {
      color: '#f59e0b',
      fontWeight: 'bold',
    },
    addedBadge: {
      backgroundColor: '#10b981',
      borderRadius: 10,
      paddingHorizontal: 7,
      paddingVertical: 2,
      marginRight: 6,
    },
    addedBadgeText: {
      color: '#ffffff',
      fontSize: 11,
      fontWeight: 'bold',
    },
    catToggleRow: {
      flexDirection: 'row',
      gap: 8,
      marginBottom: 10,
    },
    catToggleBtn: {
      flex: 1,
      minHeight: 38,
      borderRadius: 8,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    catToggleBtnActive: {
      backgroundColor: '#f59e0b22',
      borderColor: '#f59e0b',
    },
    catToggleText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textMuted,
    },
    catToggleTextActive: {
      color: '#f59e0b',
      fontWeight: 'bold',
    },
    unitPill: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 8,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
    },
    unitPillActive: {
      backgroundColor: '#0284c722',
      borderColor: '#38bdf8',
    },
    unitPillText: {
      fontSize: 12,
      color: colors.textMuted,
    },
    unitPillTextActive: {
      color: '#38bdf8',
      fontWeight: 'bold',
    },
    subHintLabel: {
      fontSize: 11,
      color: colors.textMuted,
      marginBottom: 6,
    },
    subModalInput: {
      backgroundColor: colors.background,
      borderRadius: 8,
      paddingHorizontal: 10,
      paddingVertical: 8,
      color: colors.text,
      fontSize: 13,
      marginBottom: 8,
      borderWidth: 1,
      borderColor: colors.border,
    },
    subModalBtnRow: {
      flexDirection: 'row',
      gap: 8,
      marginTop: 12,
    },
    subCancelBtn: {
      flex: 1,
      minHeight: 44,
      borderRadius: 10,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    subCancelBtnText: {
      color: colors.textMuted,
      fontSize: 13,
      fontWeight: '600',
    },
    subAddBtn: {
      flex: 1,
      minHeight: 44,
      borderRadius: 10,
      backgroundColor: '#d97706',
      alignItems: 'center',
      justifyContent: 'center',
    },
    subAddBtnText: {
      color: '#ffffff',
      fontSize: 13,
      fontWeight: 'bold',
    },
    subSelectItemRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 10,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    subSelectName: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.text,
    },
    subSelectMeta: {
      fontSize: 11,
      color: colors.textMuted,
      marginTop: 2,
    },
  });
