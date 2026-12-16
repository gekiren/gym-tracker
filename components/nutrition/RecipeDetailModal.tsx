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
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useKeepAwake } from 'expo-keep-awake';
import { MealPresetWithItems, MealPresetItem } from '../../src/db/types';
import { ApplyRecipePresetOptions } from '../../src/db/repositories/nutritionRepository';
import { useAppTheme } from '../../src/theme';
import { getDefaultMealType, getCurrentTimeStr } from '../../src/utils/nutritionUtils';
import {
  calculateItemNutrition,
  calculateRecipeTotals,
  formatAmount,
  getSmartStep,
  normalizeNumericInput,
  parseRecipeSteps,
} from '../../src/utils/recipeUtils';
import TimeWheelPicker from './TimeWheelPicker';

function KeepAwakeController() {
  useKeepAwake();
  return null;
}

const MEAL_TYPES = [
  { key: 'breakfast', label: '🌅 朝食' },
  { key: 'lunch', label: '☀️ 昼食' },
  { key: 'dinner', label: '🌙 夕食' },
  { key: 'snack', label: '☕ 間食' },
] as const;

const PORTION_OPTIONS = [
  { value: 0.25, label: '1/4' },
  { value: 0.33, label: '1/3' },
  { value: 0.5, label: '1/2' },
  { value: 1.0, label: '標準(1x)' },
  { value: 1.5, label: '1.5倍' },
  { value: 2.0, label: '2倍' },
];

interface Props {
  visible: boolean;
  recipe: MealPresetWithItems | null;
  initialTab?: 'adjust' | 'steps';
  selectedDate: string;
  onClose: () => void;
  onApply: (
    presetId: number,
    date: string,
    options: ApplyRecipePresetOptions
  ) => Promise<void>;
  onEditRecipe?: (recipe: MealPresetWithItems) => void;
}

export default function RecipeDetailModal({
  visible,
  recipe,
  initialTab = 'adjust',
  selectedDate,
  onClose,
  onApply,
  onEditRecipe,
}: Props) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [activeTab, setActiveTab] = useState<'adjust' | 'steps'>(initialTab);
  const [mealType, setMealType] = useState<string>(getDefaultMealType());
  const [mealTime, setMealTime] = useState<string>(getCurrentTimeStr());
  const [portionRatio, setPortionRatio] = useState<number>(1.0);
  const [recordMode, setRecordMode] = useState<'single_dish' | 'separate_items'>('single_dish');

  // 各食材・調味料の今回実測量テキストとON/OFF状態
  const [amountTexts, setAmountTexts] = useState<Record<number, string>>({});
  const [includedMap, setIncludedMap] = useState<Record<number, boolean>>({});

  // 作り方画面用の一時チェック状態 & 画面点灯維持トグル
  const [checkedIngredients, setCheckedIngredients] = useState<Record<number, boolean>>({});
  const [checkedSteps, setCheckedSteps] = useState<Record<number, boolean>>({});
  const [keepScreenAwake, setKeepScreenAwake] = useState<boolean>(true);
  const [isApplying, setIsApplying] = useState<boolean>(false);

  useEffect(() => {
    if (visible && recipe) {
      setActiveTab(initialTab);
      setMealType(recipe.meal_type || getDefaultMealType());
      setMealTime(recipe.meal_time || getCurrentTimeStr());
      setPortionRatio(1.0);
      setRecordMode('single_dish');

      const nextAmounts: Record<number, string> = {};
      const nextIncluded: Record<number, boolean> = {};
      for (const item of recipe.items) {
        nextAmounts[item.id] = formatAmount(item.base_amount ?? 1);
        nextIncluded[item.id] = true;
      }
      setAmountTexts(nextAmounts);
      setIncludedMap(nextIncluded);
      setCheckedIngredients({});
      setCheckedSteps({});
    }
  }, [visible, recipe, initialTab]);

  const steps = useMemo(() => parseRecipeSteps(recipe?.recipe_steps), [recipe?.recipe_steps]);

  const adjustedItems = useMemo(() => {
    if (!recipe) return [];
    return recipe.items.map((item) => ({
      item,
      actualAmount: normalizeNumericInput(amountTexts[item.id] ?? formatAmount(item.base_amount ?? 1)),
      included: includedMap[item.id] ?? true,
    }));
  }, [recipe, amountTexts, includedMap]);

  const totals = useMemo(
    () => calculateRecipeTotals(adjustedItems, portionRatio),
    [adjustedItems, portionRatio]
  );

  const ingredientEntries = useMemo(
    () => adjustedItems.filter((e) => e.item.item_category !== 'seasoning'),
    [adjustedItems]
  );
  const seasoningEntries = useMemo(
    () => adjustedItems.filter((e) => e.item.item_category === 'seasoning'),
    [adjustedItems]
  );

  const handleResetToBase = () => {
    if (!recipe) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const nextAmounts: Record<number, string> = {};
    const nextIncluded: Record<number, boolean> = {};
    for (const item of recipe.items) {
      nextAmounts[item.id] = formatAmount(item.base_amount ?? 1);
      nextIncluded[item.id] = true;
    }
    setAmountTexts(nextAmounts);
    setIncludedMap(nextIncluded);
    setPortionRatio(1.0);
  };

  const handleToggleItem = (itemId: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setIncludedMap((prev) => ({
      ...prev,
      [itemId]: !(prev[itemId] ?? true),
    }));
  };

  const handleStepAmount = (item: MealPresetItem, deltaSign: 1 | -1) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const step = getSmartStep(item.base_amount, item.unit);
    const current = normalizeNumericInput(
      amountTexts[item.id] ?? formatAmount(item.base_amount ?? 1)
    );
    const nextVal = Math.max(0, parseFloat((current + deltaSign * step).toFixed(2)));
    setAmountTexts((prev) => ({ ...prev, [item.id]: formatAmount(nextVal) }));
    if (nextVal > 0 && !(includedMap[item.id] ?? true)) {
      setIncludedMap((prev) => ({ ...prev, [item.id]: true }));
    }
  };

  const handleQuickMultiplierForItem = (item: MealPresetItem, mult: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const base = item.base_amount && item.base_amount > 0 ? item.base_amount : 1;
    const nextVal = parseFloat((base * mult).toFixed(2));
    setAmountTexts((prev) => ({ ...prev, [item.id]: formatAmount(nextVal) }));
    setIncludedMap((prev) => ({ ...prev, [item.id]: true }));
  };

  const handleConfirmApply = async () => {
    if (!recipe || isApplying) return;
    const hasAnyActive = adjustedItems.some((e) => e.included && e.actualAmount > 0);
    if (!hasAnyActive) {
      Alert.alert('記録エラー', '1品以上の食材または調味料を選択（分量 > 0）してください。');
      return;
    }

    try {
      setIsApplying(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      await onApply(recipe.id, selectedDate, {
        meal_type: mealType,
        meal_time: mealTime,
        portionRatio,
        recordMode,
        adjustedItems: adjustedItems.map((e) => ({
          itemId: e.item.id,
          actualAmount: e.actualAmount,
          included: e.included,
        })),
      });
      onClose();
    } catch {
      Alert.alert('記録エラー', '食事ログへの保存に失敗しました。');
    } finally {
      setIsApplying(false);
    }
  };

  if (!recipe) return null;

  const renderAdjustmentRow = (entry: { item: MealPresetItem; actualAmount: number; included: boolean }) => {
    const { item, actualAmount, included } = entry;
    const isSeasoning = item.item_category === 'seasoning';
    const baseAmt = item.base_amount && item.base_amount > 0 ? item.base_amount : 1;
    const unitLabel = item.unit || 'g';
    const itemNutri = calculateItemNutrition(item, actualAmount);

    return (
      <View key={`adj-${item.id}`} style={[styles.itemCard, !included && styles.itemCardDisabled]}>
        <View style={styles.itemTopRow}>
          <TouchableOpacity
            style={styles.itemCheckArea}
            onPress={() => handleToggleItem(item.id)}
            activeOpacity={0.7}
          >
            <Ionicons
              name={included ? 'checkbox' : 'square-outline'}
              size={22}
              color={included ? '#f59e0b' : colors.textMuted}
            />
            <View style={{ flex: 1 }}>
              <Text style={[styles.itemName, !included && styles.itemNameDisabled]}>
                {item.name}
              </Text>
              <Text style={styles.itemBaseHint}>
                基準: {formatAmount(baseAmt)}{unitLabel} ({Math.round(item.calories || 0)} kcal)
              </Text>
            </View>
          </TouchableOpacity>
          <Text style={[styles.itemCalcCal, !included && styles.itemNameDisabled]}>
            {included ? `${itemNutri.calories} kcal` : '除外'}
          </Text>
        </View>

        {included && (
          <>
            <View style={styles.adjustControlRow}>
              <View style={styles.stepperGroup}>
                <TouchableOpacity
                  style={styles.stepperBtn}
                  onPress={() => handleStepAmount(item, -1)}
                  activeOpacity={0.7}
                >
                  <Ionicons name="remove" size={18} color={colors.text} />
                </TouchableOpacity>

                <View style={styles.amountInputWrap}>
                  <TextInput
                    style={styles.amountInput}
                    value={amountTexts[item.id] ?? formatAmount(baseAmt)}
                    onChangeText={(txt) =>
                      setAmountTexts((prev) => ({ ...prev, [item.id]: txt }))
                    }
                    keyboardType="decimal-pad"
                    selectTextOnFocus
                  />
                  <Text style={styles.amountUnitText}>{unitLabel}</Text>
                </View>

                <TouchableOpacity
                  style={styles.stepperBtn}
                  onPress={() => handleStepAmount(item, 1)}
                  activeOpacity={0.7}
                >
                  <Ionicons name="add" size={18} color={colors.text} />
                </TouchableOpacity>
              </View>

              {isSeasoning && (
                <View style={styles.quickRatioRow}>
                  {[
                    { m: 0.5, label: '少なめ' },
                    { m: 1.0, label: '標準' },
                    { m: 1.5, label: '多め' },
                  ].map((opt) => {
                    const isMatch = Math.abs(actualAmount - baseAmt * opt.m) < 0.05;
                    return (
                      <TouchableOpacity
                        key={opt.label}
                        style={[styles.quickRatioChip, isMatch && styles.quickRatioChipActive]}
                        onPress={() => handleQuickMultiplierForItem(item, opt.m)}
                      >
                        <Text
                          style={[
                            styles.quickRatioChipText,
                            isMatch && styles.quickRatioChipTextActive,
                          ]}
                        >
                          {opt.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            </View>

            <Text style={styles.itemCalcPfc}>
              P: {itemNutri.protein}g / F: {itemNutri.fat}g / C: {itemNutri.carbs}g / 塩: {itemNutri.sodium}g
            </Text>
          </>
        )}
      </View>
    );
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      {visible && activeTab === 'steps' && keepScreenAwake && <KeepAwakeController />}
      <KeyboardAvoidingView
        style={styles.modalOverlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.modalContent}>
          {/* ヘッダー */}
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <View style={styles.headerMetaRow}>
                <Text style={styles.headerSubtitle}>🍳 自炊メニュー・レシピ</Text>
                {Boolean(recipe.cooking_time_minutes) && (
                  <Text style={styles.headerMetaPill}>⏱ {recipe.cooking_time_minutes}分</Text>
                )}
                {Boolean(recipe.servings && recipe.servings !== 1) && (
                  <Text style={styles.headerMetaPill}>🍽 {formatAmount(recipe.servings!)}人前</Text>
                )}
              </View>
              <Text style={styles.headerTitle} numberOfLines={2}>
                {recipe.name}
              </Text>
            </View>

            <View style={styles.headerActionBtns}>
              {onEditRecipe && (
                <TouchableOpacity
                  style={styles.headerEditBtn}
                  onPress={() => {
                    onClose();
                    onEditRecipe(recipe);
                  }}
                >
                  <Ionicons name="pencil" size={16} color="#3b82f6" />
                  <Text style={styles.headerEditBtnText}>編集</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity onPress={onClose} style={styles.closeButton}>
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
          </View>

          {/* タブ切替 */}
          <View style={styles.tabBar}>
            <TouchableOpacity
              style={[styles.tabBtn, activeTab === 'adjust' && styles.tabBtnActive]}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                setActiveTab('adjust');
              }}
            >
              <Ionicons
                name="options-outline"
                size={16}
                color={activeTab === 'adjust' ? '#f59e0b' : colors.textMuted}
              />
              <Text style={[styles.tabBtnText, activeTab === 'adjust' && styles.tabBtnTextActive]}>
                分量調整して記録
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.tabBtn, activeTab === 'steps' && styles.tabBtnActive]}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                setActiveTab('steps');
              }}
            >
              <Ionicons
                name="book-outline"
                size={16}
                color={activeTab === 'steps' ? '#f59e0b' : colors.textMuted}
              />
              <Text style={[styles.tabBtnText, activeTab === 'steps' && styles.tabBtnTextActive]}>
                作り方 ({steps.length}工程)
              </Text>
            </TouchableOpacity>
          </View>

          {activeTab === 'adjust' ? (
            <>
              <ScrollView
                style={styles.scrollBody}
                contentContainerStyle={styles.scrollContent}
                keyboardShouldPersistTaps="handled"
              >
                {/* 食事区分・時間 */}
                <View style={styles.sectionBlock}>
                  <Text style={styles.sectionLabel}>🍽️ 食事区分</Text>
                  <View style={styles.mealTypeRow}>
                    {MEAL_TYPES.map((t) => {
                      const active = mealType === t.key;
                      return (
                        <TouchableOpacity
                          key={t.key}
                          style={[styles.mealTypeBtn, active && styles.mealTypeBtnActive]}
                          onPress={() => {
                            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                            setMealType(t.key);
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

                <View style={styles.sectionBlock}>
                  <Text style={styles.sectionLabel}>⏰ 記録時間</Text>
                  <TimeWheelPicker value={mealTime} onChange={setMealTime} />
                </View>

                {/* 食べた割合（取り分け比率） */}
                <View style={styles.sectionBlock}>
                  <View style={styles.labelRow}>
                    <Text style={styles.sectionLabel}>🥣 食べた割合（取り分け）</Text>
                    <TouchableOpacity onPress={handleResetToBase}>
                      <Text style={styles.resetLinkText}>↺ 基準量にリセット</Text>
                    </TouchableOpacity>
                  </View>
                  <View style={styles.portionRow}>
                    {PORTION_OPTIONS.map((opt) => {
                      const active = Math.abs(portionRatio - opt.value) < 0.01;
                      return (
                        <TouchableOpacity
                          key={opt.label}
                          style={[styles.portionChip, active && styles.portionChipActive]}
                          onPress={() => {
                            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                            setPortionRatio(opt.value);
                          }}
                        >
                          <Text
                            style={[styles.portionChipText, active && styles.portionChipTextActive]}
                          >
                            {opt.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                {/* 食材リスト */}
                {ingredientEntries.length > 0 && (
                  <View style={styles.sectionBlock}>
                    <Text style={styles.sectionLabel}>
                      🥗 食材の分量調整 ({ingredientEntries.filter((e) => e.included).length}/{ingredientEntries.length})
                    </Text>
                    <View style={styles.cardsColumn}>
                      {ingredientEntries.map(renderAdjustmentRow)}
                    </View>
                  </View>
                )}

                {/* 調味料リスト */}
                {seasoningEntries.length > 0 && (
                  <View style={styles.sectionBlock}>
                    <Text style={styles.sectionLabel}>
                      🧂 調味料の分量調整 ({seasoningEntries.filter((e) => e.included).length}/{seasoningEntries.length})
                    </Text>
                    <View style={styles.cardsColumn}>
                      {seasoningEntries.map(renderAdjustmentRow)}
                    </View>
                  </View>
                )}

                {/* 記録形式選択 */}
                <View style={styles.sectionBlock}>
                  <Text style={styles.sectionLabel}>📝 ログの記録形式</Text>
                  <View style={styles.recordModeRow}>
                    <TouchableOpacity
                      style={[
                        styles.recordModeBtn,
                        recordMode === 'single_dish' && styles.recordModeBtnActive,
                      ]}
                      onPress={() => setRecordMode('single_dish')}
                    >
                      <Text
                        style={[
                          styles.recordModeText,
                          recordMode === 'single_dish' && styles.recordModeTextActive,
                        ]}
                      >
                        🍳 料理1件にまとめる
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[
                        styles.recordModeBtn,
                        recordMode === 'separate_items' && styles.recordModeBtnActive,
                      ]}
                      onPress={() => setRecordMode('separate_items')}
                    >
                      <Text
                        style={[
                          styles.recordModeText,
                          recordMode === 'separate_items' && styles.recordModeTextActive,
                        ]}
                      >
                        🥗 食材別に個別記録
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* 合計栄養サマリー */}
                <View style={styles.summaryBox}>
                  <View style={styles.summaryHeader}>
                    <Text style={styles.summaryTitle}>
                      📊 記録合計{portionRatio !== 1 ? ` (×${formatAmount(portionRatio)} 取り分け)` : ''}
                    </Text>
                    <Text style={styles.summaryCal}>{totals.calories} kcal</Text>
                  </View>
                  <View style={styles.summaryPfcRow}>
                    <Text style={styles.summaryPfcItem}>
                      P: <Text style={styles.pfcVal}>{totals.protein}g</Text>
                    </Text>
                    <Text style={styles.summaryPfcItem}>
                      F: <Text style={styles.pfcVal}>{totals.fat}g</Text>
                    </Text>
                    <Text style={styles.summaryPfcItem}>
                      C: <Text style={styles.pfcVal}>{totals.carbs}g</Text>
                    </Text>
                    <Text style={styles.summaryPfcItem}>
                      塩: <Text style={styles.pfcVal}>{totals.sodium}g</Text>
                    </Text>
                    {totals.fiber > 0 && (
                      <Text style={styles.summaryPfcItem}>
                        繊維: <Text style={styles.pfcVal}>{totals.fiber}g</Text>
                      </Text>
                    )}
                  </View>
                </View>
              </ScrollView>

              <View style={styles.footer}>
                <TouchableOpacity
                  style={styles.cancelBtn}
                  onPress={onClose}
                  disabled={isApplying}
                >
                  <Text style={styles.cancelBtnText}>キャンセル</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.applyBtn, isApplying && styles.applyBtnDisabled]}
                  onPress={handleConfirmApply}
                  disabled={isApplying}
                  activeOpacity={0.8}
                >
                  <Ionicons name="checkmark-circle" size={18} color="#ffffff" style={{ marginRight: 6 }} />
                  <Text style={styles.applyBtnText}>
                    {isApplying ? '記録中...' : `${selectedDate} に記録する`}
                  </Text>
                </TouchableOpacity>
              </View>
            </>
          ) : (
            /* 📖 作り方タブ */
            <>
              <ScrollView style={styles.scrollBody} contentContainerStyle={styles.scrollContent}>
                {/* 調理中キープアウェイクバー */}
                <View style={styles.cookModeBar}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cookModeTitle}>🔆 調理中の画面消灯防止</Text>
                    <Text style={styles.cookModeSub}>手順を見ながら調理する際に便利です</Text>
                  </View>
                  <TouchableOpacity
                    style={[styles.awakeToggle, keepScreenAwake && styles.awakeToggleActive]}
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                      setKeepScreenAwake((prev) => !prev);
                    }}
                  >
                    <Text
                      style={[
                        styles.awakeToggleText,
                        keepScreenAwake && styles.awakeToggleTextActive,
                      ]}
                    >
                      {keepScreenAwake ? 'ON' : 'OFF'}
                    </Text>
                  </TouchableOpacity>
                </View>

                {/* 材料・調味料リスト（現在の調整分量を反映） */}
                <View style={styles.sectionBlock}>
                  <View style={styles.labelRow}>
                    <Text style={styles.sectionLabel}>
                      🧺 材料・調味料（現在の調整分量）
                    </Text>
                    <Text style={styles.tapTipText}>タップで準備チェック</Text>
                  </View>
                  <View style={styles.recipeIngredientsBox}>
                    {adjustedItems
                      .filter((e) => e.included && e.actualAmount > 0)
                      .map((entry) => {
                        const isDone = Boolean(checkedIngredients[entry.item.id]);
                        return (
                          <TouchableOpacity
                            key={`ing-${entry.item.id}`}
                            style={[
                              styles.recipeIngRow,
                              isDone && styles.recipeIngRowDone,
                            ]}
                            onPress={() => {
                              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                              setCheckedIngredients((prev) => ({
                                ...prev,
                                [entry.item.id]: !prev[entry.item.id],
                              }));
                            }}
                          >
                            <Ionicons
                              name={isDone ? 'checkmark-circle' : 'ellipse-outline'}
                              size={18}
                              color={isDone ? '#10b981' : colors.textMuted}
                            />
                            <Text style={[styles.recipeIngName, isDone && styles.strikeText]}>
                              {entry.item.name}
                            </Text>
                            <Text style={[styles.recipeIngAmt, isDone && styles.strikeText]}>
                              {formatAmount(entry.actualAmount)}
                              {entry.item.unit || ''}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                  </View>
                </View>

                {/* 作り方手順 */}
                <View style={styles.sectionBlock}>
                  <View style={styles.labelRow}>
                    <Text style={styles.sectionLabel}>👨‍🍳 作り方</Text>
                    {steps.length > 0 && (
                      <Text style={styles.tapTipText}>タップで工程チェック</Text>
                    )}
                  </View>

                  {steps.length === 0 ? (
                    <View style={styles.emptyStepsBox}>
                      <Ionicons name="document-text-outline" size={28} color={colors.textMuted} />
                      <Text style={styles.emptyStepsText}>
                        作り方の手順がまだ登録されていません。
                      </Text>
                      {onEditRecipe && (
                        <TouchableOpacity
                          style={styles.addStepsPromptBtn}
                          onPress={() => {
                            onClose();
                            onEditRecipe(recipe);
                          }}
                        >
                          <Text style={styles.addStepsPromptBtnText}>✏️ 作り方を登録する</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  ) : (
                    <View style={styles.stepsList}>
                      {steps.map((stepText, idx) => {
                        const isDone = Boolean(checkedSteps[idx]);
                        return (
                          <TouchableOpacity
                            key={`step-${idx}`}
                            style={[styles.stepCard, isDone && styles.stepCardDone]}
                            onPress={() => {
                              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                              setCheckedSteps((prev) => ({ ...prev, [idx]: !prev[idx] }));
                            }}
                            activeOpacity={0.75}
                          >
                            <View
                              style={[
                                styles.stepNumBadge,
                                isDone && styles.stepNumBadgeDone,
                              ]}
                            >
                              {isDone ? (
                                <Ionicons name="checkmark" size={14} color="#ffffff" />
                              ) : (
                                <Text style={styles.stepNumText}>{idx + 1}</Text>
                              )}
                            </View>
                            <Text style={[styles.stepBodyText, isDone && styles.strikeText]}>
                              {stepText}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  )}
                </View>

                {/* メモ・コツ */}
                {Boolean(recipe.memo) && (
                  <View style={styles.recipeMemoBox}>
                    <Text style={styles.recipeMemoLabel}>💡 調理のポイント・メモ</Text>
                    <Text style={styles.recipeMemoText}>{recipe.memo}</Text>
                  </View>
                )}
              </ScrollView>

              <View style={styles.footer}>
                <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
                  <Text style={styles.cancelBtnText}>閉じる</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.applyBtn}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                    setActiveTab('adjust');
                  }}
                >
                  <Ionicons name="options-outline" size={18} color="#ffffff" style={{ marginRight: 6 }} />
                  <Text style={styles.applyBtnText}>分量を調整して記録する</Text>
                </TouchableOpacity>
              </View>
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const createStyles = (colors: ReturnType<typeof useAppTheme>['colors']) =>
  StyleSheet.create({
    modalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0, 0, 0, 0.78)',
      justifyContent: 'flex-end',
    },
    modalContent: {
      backgroundColor: colors.card,
      borderColor: colors.border,
      maxHeight: '92%',
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      borderWidth: 1,
      borderBottomWidth: 0,
      paddingTop: 16,
      paddingBottom: Platform.OS === 'ios' ? 34 : 20,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingBottom: 12,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    headerMetaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 6,
    },
    headerSubtitle: {
      fontSize: 12,
      fontWeight: '700',
      color: '#f59e0b',
    },
    headerMetaPill: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textMuted,
      backgroundColor: colors.background,
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 6,
    },
    headerTitle: {
      fontSize: 18,
      fontWeight: 'bold',
      color: colors.text,
      marginTop: 4,
    },
    headerActionBtns: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginLeft: 8,
    },
    headerEditBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      minHeight: 36,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 8,
      backgroundColor: '#3b82f61a',
    },
    headerEditBtnText: {
      fontSize: 12,
      fontWeight: '700',
      color: '#3b82f6',
    },
    closeButton: {
      width: 44,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 22,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
    },
    tabBar: {
      flexDirection: 'row',
      paddingHorizontal: 16,
      paddingVertical: 10,
      gap: 8,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    tabBtn: {
      flex: 1,
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      borderRadius: 10,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
    },
    tabBtnActive: {
      backgroundColor: '#f59e0b1f',
      borderColor: '#f59e0b',
    },
    tabBtnText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textMuted,
    },
    tabBtnTextActive: {
      color: '#f59e0b',
      fontWeight: 'bold',
    },
    scrollBody: {
      paddingHorizontal: 16,
    },
    scrollContent: {
      paddingVertical: 12,
      paddingBottom: 20,
    },
    sectionBlock: {
      marginBottom: 16,
    },
    labelRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 8,
    },
    sectionLabel: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 8,
    },
    tapTipText: {
      fontSize: 12,
      color: colors.textMuted,
    },
    resetLinkText: {
      fontSize: 12,
      fontWeight: '700',
      color: '#38bdf8',
    },
    mealTypeRow: {
      flexDirection: 'row',
      gap: 8,
    },
    mealTypeBtn: {
      flex: 1,
      minHeight: 40,
      justifyContent: 'center',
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
    portionRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
    },
    portionChip: {
      minHeight: 36,
      paddingHorizontal: 11,
      paddingVertical: 6,
      borderRadius: 8,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      justifyContent: 'center',
      alignItems: 'center',
    },
    portionChipActive: {
      backgroundColor: '#0284c722',
      borderColor: '#38bdf8',
    },
    portionChipText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textMuted,
    },
    portionChipTextActive: {
      color: '#38bdf8',
      fontWeight: 'bold',
    },
    cardsColumn: {
      gap: 8,
    },
    itemCard: {
      backgroundColor: colors.background,
      borderRadius: 12,
      padding: 12,
      borderWidth: 1,
      borderColor: colors.border,
    },
    itemCardDisabled: {
      opacity: 0.5,
    },
    itemTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    itemCheckArea: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    itemName: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.text,
    },
    itemNameDisabled: {
      textDecorationLine: 'line-through',
      color: colors.textMuted,
    },
    itemBaseHint: {
      fontSize: 11,
      color: colors.textMuted,
      marginTop: 2,
    },
    itemCalcCal: {
      fontSize: 14,
      fontWeight: 'bold',
      color: '#f59e0b',
    },
    adjustControlRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      flexWrap: 'wrap',
      gap: 8,
      marginTop: 10,
    },
    stepperGroup: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    stepperBtn: {
      width: 40,
      height: 40,
      borderRadius: 10,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    amountInputWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      paddingHorizontal: 10,
      height: 40,
      minWidth: 94,
    },
    amountInput: {
      color: colors.text,
      fontSize: 15,
      fontWeight: 'bold',
      textAlign: 'right',
      minWidth: 46,
      padding: 0,
    },
    amountUnitText: {
      fontSize: 12,
      color: colors.textMuted,
      marginLeft: 4,
      fontWeight: '600',
    },
    quickRatioRow: {
      flexDirection: 'row',
      gap: 4,
    },
    quickRatioChip: {
      paddingHorizontal: 8,
      paddingVertical: 6,
      minHeight: 32,
      justifyContent: 'center',
      borderRadius: 8,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
    },
    quickRatioChipActive: {
      backgroundColor: '#f59e0b22',
      borderColor: '#f59e0b',
    },
    quickRatioChipText: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textMuted,
    },
    quickRatioChipTextActive: {
      color: '#f59e0b',
      fontWeight: 'bold',
    },
    itemCalcPfc: {
      fontSize: 11,
      color: colors.textMuted,
      marginTop: 8,
    },
    recordModeRow: {
      flexDirection: 'row',
      gap: 8,
    },
    recordModeBtn: {
      flex: 1,
      minHeight: 40,
      justifyContent: 'center',
      alignItems: 'center',
      borderRadius: 8,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 8,
    },
    recordModeBtnActive: {
      backgroundColor: '#10b9811f',
      borderColor: '#10b981',
    },
    recordModeText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textMuted,
    },
    recordModeTextActive: {
      color: '#10b981',
      fontWeight: 'bold',
    },
    summaryBox: {
      backgroundColor: '#f59e0b14',
      borderColor: '#d97706',
      borderWidth: 1,
      borderRadius: 12,
      padding: 12,
      marginTop: 4,
    },
    summaryHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 6,
    },
    summaryTitle: {
      fontSize: 12,
      fontWeight: '700',
      color: '#f59e0b',
    },
    summaryCal: {
      fontSize: 17,
      fontWeight: 'bold',
      color: '#f59e0b',
    },
    summaryPfcRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 12,
    },
    summaryPfcItem: {
      fontSize: 12,
      color: colors.textMuted,
    },
    pfcVal: {
      fontWeight: 'bold',
      color: colors.text,
    },
    cookModeBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: colors.background,
      borderRadius: 12,
      padding: 12,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: 16,
      gap: 12,
    },
    cookModeTitle: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.text,
    },
    cookModeSub: {
      fontSize: 11,
      color: colors.textMuted,
      marginTop: 2,
    },
    awakeToggle: {
      minWidth: 54,
      minHeight: 34,
      borderRadius: 8,
      backgroundColor: colors.card,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 12,
    },
    awakeToggleActive: {
      backgroundColor: '#f59e0b',
      borderColor: '#f59e0b',
    },
    awakeToggleText: {
      fontSize: 12,
      fontWeight: 'bold',
      color: colors.textMuted,
    },
    awakeToggleTextActive: {
      color: '#ffffff',
    },
    recipeIngredientsBox: {
      backgroundColor: colors.background,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: 'hidden',
    },
    recipeIngRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: 12,
      paddingVertical: 11,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    recipeIngRowDone: {
      opacity: 0.5,
    },
    recipeIngName: {
      flex: 1,
      fontSize: 14,
      fontWeight: '600',
      color: colors.text,
    },
    recipeIngAmt: {
      fontSize: 14,
      fontWeight: 'bold',
      color: '#f59e0b',
    },
    strikeText: {
      textDecorationLine: 'line-through',
      color: colors.textMuted,
    },
    emptyStepsBox: {
      backgroundColor: colors.background,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 24,
      alignItems: 'center',
      gap: 8,
    },
    emptyStepsText: {
      fontSize: 13,
      color: colors.textMuted,
      textAlign: 'center',
    },
    addStepsPromptBtn: {
      marginTop: 6,
      backgroundColor: '#3b82f622',
      borderColor: '#3b82f6',
      borderWidth: 1,
      borderRadius: 8,
      paddingHorizontal: 14,
      paddingVertical: 8,
    },
    addStepsPromptBtnText: {
      fontSize: 13,
      fontWeight: '700',
      color: '#3b82f6',
    },
    stepsList: {
      gap: 10,
    },
    stepCard: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 12,
      backgroundColor: colors.background,
      borderRadius: 12,
      padding: 14,
      borderWidth: 1,
      borderColor: colors.border,
    },
    stepCardDone: {
      opacity: 0.55,
    },
    stepNumBadge: {
      width: 26,
      height: 26,
      borderRadius: 13,
      backgroundColor: '#f59e0b',
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 1,
    },
    stepNumBadgeDone: {
      backgroundColor: '#10b981',
    },
    stepNumText: {
      color: '#ffffff',
      fontSize: 13,
      fontWeight: 'bold',
    },
    stepBodyText: {
      flex: 1,
      fontSize: 14,
      lineHeight: 22,
      color: colors.text,
    },
    recipeMemoBox: {
      backgroundColor: colors.background,
      borderRadius: 12,
      padding: 12,
      borderWidth: 1,
      borderColor: colors.border,
    },
    recipeMemoLabel: {
      fontSize: 12,
      fontWeight: '700',
      color: '#38bdf8',
      marginBottom: 4,
    },
    recipeMemoText: {
      fontSize: 13,
      lineHeight: 20,
      color: colors.textMuted,
    },
    footer: {
      flexDirection: 'row',
      gap: 10,
      paddingHorizontal: 16,
      paddingTop: 12,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    cancelBtn: {
      flex: 1,
      minHeight: 48,
      paddingVertical: 12,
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
    applyBtn: {
      flex: 2,
      minHeight: 48,
      flexDirection: 'row',
      paddingVertical: 12,
      borderRadius: 12,
      backgroundColor: '#d97706',
      alignItems: 'center',
      justifyContent: 'center',
    },
    applyBtnDisabled: {
      opacity: 0.6,
    },
    applyBtnText: {
      color: '#ffffff',
      fontSize: 14,
      fontWeight: 'bold',
    },
  });
