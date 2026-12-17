import React, { useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { MealPresetWithItems } from '../../src/db/types';
import { useAppTheme } from '../../src/theme';
import { calculateRecipeTotals, formatAmount, parseRecipeSteps } from '../../src/utils/recipeUtils';

interface Props {
  recipes: MealPresetWithItems[];
  onOpenRecipe: (recipe: MealPresetWithItems, initialTab: 'adjust' | 'steps') => void;
  onOpenManage: () => void;
}

const MEAL_TYPE_BADGES: Record<string, { label: string; color: string }> = {
  breakfast: { label: '朝', color: '#f59e0b' },
  lunch: { label: '昼', color: '#3b82f6' },
  dinner: { label: '夕', color: '#6366f1' },
  snack: { label: '間', color: '#10b981' },
};

export default function QuickRecipesBar({
  recipes,
  onOpenRecipe,
  onOpenManage,
}: Props) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  if (!recipes || recipes.length === 0) {
    return (
      <View style={styles.emptyContainer}>
        <TouchableOpacity
          style={styles.emptyButton}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
            onOpenManage();
          }}
          activeOpacity={0.7}
        >
          <View style={styles.emptyLeft}>
            <Ionicons name="flame-outline" size={16} color="#f59e0b" />
            <Text style={styles.emptyText} numberOfLines={2}>
              自炊レシピを登録して分量調整＆作り方をすぐ確認
            </Text>
          </View>
          <View style={styles.emptyActionBadge}>
            <Text style={styles.emptyActionText}>＋ レシピ登録</Text>
          </View>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <View style={styles.titleWithIcon}>
          <Text style={styles.sectionTitle}>🍳 自炊メニュー・レシピ</Text>
          <Text style={styles.subCount}>({recipes.length}品)</Text>
        </View>
        <TouchableOpacity
          style={styles.editBtn}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
            onOpenManage();
          }}
          activeOpacity={0.7}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Ionicons name="settings-outline" size={13} color="#f59e0b" />
          <Text style={styles.editBtnText}>レシピ管理</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {recipes.map((recipe, index) => {
          const totals = calculateRecipeTotals(
            recipe.items.map((item) => ({
              item,
              actualAmount: item.base_amount ?? 1,
              included: true,
            })),
            1.0
          );
          const stepsCount = parseRecipeSteps(recipe.recipe_steps).length;
          const badge = recipe.meal_type ? MEAL_TYPE_BADGES[recipe.meal_type] : null;

          return (
            <TouchableOpacity
              key={`recipe-${recipe.id ?? index}`}
              style={styles.chip}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                onOpenRecipe(recipe, 'adjust');
              }}
              onLongPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
                onOpenManage();
              }}
              delayLongPress={400}
              activeOpacity={0.78}
            >
              <View style={styles.chipTopRow}>
                {badge && (
                  <View style={[styles.typeBadge, { backgroundColor: badge.color }]}>
                    <Text style={styles.typeBadgeText}>{badge.label}</Text>
                  </View>
                )}
                {Boolean(recipe.cooking_time_minutes) && (
                  <Text style={styles.metaTag}>⏱ {recipe.cooking_time_minutes}分</Text>
                )}
                {Boolean(recipe.servings && recipe.servings > 1) && (
                  <Text style={styles.metaTag}>🍽 {formatAmount(recipe.servings!)}食</Text>
                )}
                <Text style={styles.metaTag}>{recipe.items.length}種</Text>
              </View>

              <Text style={styles.chipName} numberOfLines={1}>
                {recipe.name}
              </Text>

              <View style={styles.chipBottomRow}>
                <Text style={styles.chipCal} numberOfLines={1}>
                  {totals.calories > 0
                    ? recipe.servings && recipe.servings > 1
                      ? `1食約${Math.round(totals.calories / recipe.servings)}kcal`
                      : `${totals.calories}kcal`
                    : '栄養未設定'}
                </Text>
                <TouchableOpacity
                  style={styles.stepsQuickBtn}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                    onOpenRecipe(recipe, 'steps');
                  }}
                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  activeOpacity={0.7}
                >
                  <Ionicons name="book-outline" size={12} color="#fbbf24" />
                  <Text style={styles.stepsQuickBtnText}>
                    {stepsCount > 0 ? `作り方(${stepsCount})` : '作り方'}
                  </Text>
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          );
        })}

        <TouchableOpacity
          style={styles.addChip}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
            onOpenManage();
          }}
          activeOpacity={0.7}
        >
          <Ionicons name="add" size={16} color="#f59e0b" />
          <Text style={styles.addChipText}>レシピ追加</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const createStyles = (colors: ReturnType<typeof useAppTheme>['colors']) =>
  StyleSheet.create({
    container: {
      marginVertical: 6,
      backgroundColor: colors.card,
      borderRadius: 12,
      paddingVertical: 12,
      paddingHorizontal: 14,
      borderWidth: 1,
      borderColor: colors.border,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 8,
    },
    titleWithIcon: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    sectionTitle: {
      fontSize: 13,
      fontWeight: 'bold',
      color: colors.textMuted,
    },
    subCount: {
      fontSize: 12,
      color: colors.textMuted,
    },
    editBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      minHeight: 32,
      paddingVertical: 4,
      paddingHorizontal: 8,
      borderRadius: 6,
      backgroundColor: '#f59e0b1a',
    },
    editBtnText: {
      fontSize: 12,
      fontWeight: '600',
      color: '#f59e0b',
    },
    emptyContainer: {
      marginVertical: 6,
      backgroundColor: colors.card,
      borderRadius: 12,
      paddingVertical: 8,
      paddingHorizontal: 12,
      borderWidth: 1,
      borderColor: colors.border,
    },
    emptyButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      minHeight: 36,
    },
    emptyLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      flex: 1,
    },
    emptyText: {
      fontSize: 12,
      color: colors.textMuted,
      flex: 1,
    },
    emptyActionBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: '#f59e0b22',
      borderWidth: 1,
      borderColor: '#f59e0b',
      borderRadius: 8,
      paddingVertical: 4,
      paddingHorizontal: 8,
      flexShrink: 0,
    },
    emptyActionText: {
      fontSize: 12,
      color: '#f59e0b',
      fontWeight: 'bold',
    },
    scrollContent: {
      flexDirection: 'row',
      alignItems: 'stretch',
      gap: 8,
      paddingVertical: 2,
    },
    chip: {
      backgroundColor: '#f59e0b12',
      borderColor: '#d97706',
      borderWidth: 1,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 9,
      minWidth: 162,
      maxWidth: 210,
      justifyContent: 'space-between',
    },
    chipTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      marginBottom: 5,
    },
    typeBadge: {
      borderRadius: 4,
      paddingHorizontal: 5,
      paddingVertical: 1,
    },
    typeBadgeText: {
      color: '#ffffff',
      fontSize: 10,
      fontWeight: 'bold',
    },
    metaTag: {
      fontSize: 11,
      color: colors.textMuted,
      fontWeight: '600',
    },
    chipName: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 8,
    },
    chipBottomRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    chipCal: {
      fontSize: 12,
      color: '#f59e0b',
      fontWeight: 'bold',
    },
    stepsQuickBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      backgroundColor: '#f59e0b26',
      borderWidth: 1,
      borderColor: '#f59e0b66',
      borderRadius: 6,
      paddingHorizontal: 7,
      paddingVertical: 3,
      minHeight: 26,
    },
    stepsQuickBtnText: {
      fontSize: 11,
      fontWeight: '700',
      color: '#fbbf24',
    },
    addChip: {
      backgroundColor: '#f59e0b0a',
      borderColor: '#f59e0b88',
      borderWidth: 1,
      borderStyle: 'dashed',
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 8,
      alignItems: 'center',
      justifyContent: 'center',
      minWidth: 92,
      gap: 4,
    },
    addChipText: {
      fontSize: 12,
      color: '#f59e0b',
      fontWeight: '600',
    },
  });
