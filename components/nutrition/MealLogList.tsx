import React, { useState, useMemo } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, Image, TextInput } from 'react-native';
import { MealLog, MealFavorite } from '../../src/db/types';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../../src/theme';

const MEAL_TYPE_LABELS: Record<string, string> = {
  breakfast: '🌅 朝食',
  lunch: '☀️ 昼食',
  dinner: '🌙 夕食',
  snack: '☕ 間食',
};

const MEAL_TYPE_COLORS: Record<string, string> = {
  breakfast: '#f59e0b',
  lunch: '#3b82f6',
  dinner: '#6366f1',
  snack: '#10b981',
};

const FILTER_TABS = [
  { key: 'all', label: 'すべて' },
  { key: 'breakfast', label: '🌅 朝食' },
  { key: 'lunch', label: '☀️ 昼食' },
  { key: 'dinner', label: '🌙 夕食' },
  { key: 'snack', label: '☕ 間食' },
  { key: 'photo', label: '📷 写真あり' },
] as const;

interface Props {
  mealLogs: MealLog[];
  favorites?: MealFavorite[];
  onDeleteMeal: (id: number) => void;
  onEditMeal: (log: MealLog) => void;
  onToggleFavorite?: (log: MealLog) => void;
  onPreviewPhoto?: (log: MealLog) => void;
  onDeletePresetGroup?: (groupId: string, presetName?: string) => void;
  onCreatePresetFromLogs?: (logs: MealLog[]) => void;
}

export default function MealLogList({
  mealLogs,
  onDeleteMeal,
  onEditMeal,
  onPreviewPhoto,
  onDeletePresetGroup,
  onCreatePresetFromLogs,
}: Props) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [selectedFilter, setSelectedFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const groupCountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const log of mealLogs) {
      if (log.preset_log_group_id) {
        map.set(log.preset_log_group_id, (map.get(log.preset_log_group_id) || 0) + 1);
      }
    }
    return map;
  }, [mealLogs]);

  const filteredLogs = useMemo(() => {
    return mealLogs.filter((log) => {
      // 1. タイプ/写真フィルター
      if (selectedFilter === 'photo' && !log.photo_url) return false;
      if (
        selectedFilter !== 'all' &&
        selectedFilter !== 'photo' &&
        log.meal_type !== selectedFilter
      ) {
        return false;
      }
      // 2. 検索キーワードフィルター
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const matchName = (log.name || '').toLowerCase().includes(q);
        const matchMemo = (log.memo || '').toLowerCase().includes(q);
        if (!matchName && !matchMemo) return false;
      }
      return true;
    });
  }, [mealLogs, selectedFilter, searchQuery]);

  if (mealLogs.length === 0) {
    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyText}>🍽️ 本日の食事記録はありません。</Text>
        <Text style={styles.emptySubText}>
          「📷 写真記録」「💬 チャット入力」「✏️ 手動入力」「⭐ 履歴から」ボタンから食事を追加してください。
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.sectionHeaderRow}>
        <Text style={styles.sectionTitle}>
          📝 食事ログ一覧 ({filteredLogs.length}/{mealLogs.length}件)
        </Text>
        {onCreatePresetFromLogs && mealLogs.length > 0 && (
          <TouchableOpacity
            style={styles.createPresetHeaderBtn}
            onPress={() => onCreatePresetFromLogs(mealLogs)}
            activeOpacity={0.7}
          >
            <Ionicons name="bookmark-outline" size={13} color="#10b981" />
            <Text style={styles.createPresetHeaderBtnText}>セット保存</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* 検索バー */}
      <View style={styles.searchBar}>
        <Ionicons name="search" size={16} color={colors.textMuted} style={{ marginRight: 6 }} />
        <TextInput
          style={styles.searchInput}
          placeholder="食事名やメモで検索..."
          placeholderTextColor={colors.textMuted}
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={() => setSearchQuery('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Ionicons name="close-circle" size={18} color={colors.textMuted} />
          </TouchableOpacity>
        )}
      </View>

      {/* フィルタータブバー */}
      <View style={styles.filterBar}>
        {FILTER_TABS.map((tab) => {
          const active = selectedFilter === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              style={[styles.filterTab, active && styles.filterTabActive]}
              onPress={() => setSelectedFilter(tab.key)}
            >
              <Text style={[styles.filterTabText, active && styles.filterTabTextActive]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {filteredLogs.length === 0 ? (
        <View style={styles.noMatchContainer}>
          <Text style={styles.noMatchText}>条件に該当する食事ログがありません。</Text>
        </View>
      ) : (
        filteredLogs.map((log, idx) => {
          const typeLabel = MEAL_TYPE_LABELS[log.meal_type ?? ''] ?? '🍴 食事';
          const typeColor = MEAL_TYPE_COLORS[log.meal_type ?? ''] ?? '#3b82f6';
          const displayTime =
            log.meal_time ||
            (log.created_at ? new Date(log.created_at).toTimeString().slice(0, 5) : '');
          const isRecipeLog = Boolean(log.preset_log_group_id?.startsWith('recipe_'));
          const groupCount = log.preset_log_group_id
            ? groupCountMap.get(log.preset_log_group_id) || 1
            : 0;
          const showGroupDelete =
            Boolean(log.preset_log_group_id && onDeletePresetGroup) &&
            (!isRecipeLog || groupCount > 1);

          return (
            <View key={`${log.id}-${idx}`} style={styles.logCard}>
              <View style={styles.cardHeader}>
                <View style={[styles.typeBadge, { backgroundColor: typeColor }]}>
                  <Text style={styles.typeBadgeText}>{typeLabel}</Text>
                </View>
                {Boolean(log.preset_name || log.preset_log_group_id) && (
                  <View style={[styles.presetBadge, isRecipeLog && styles.recipeBadge]}>
                    <Text
                      style={[styles.presetBadgeText, isRecipeLog && styles.recipeBadgeText]}
                      numberOfLines={1}
                    >
                      {isRecipeLog ? '🍳' : '🍱'} {log.preset_name || (isRecipeLog ? '自炊' : 'セット')}
                    </Text>
                  </View>
                )}
                {Boolean(displayTime) && (
                  <Text style={styles.timeText}>⏰ {displayTime}</Text>
                )}
                <Text style={styles.mealName} numberOfLines={1}>{log.name || '無題'}</Text>
                <Text style={styles.caloriesText}>{log.calories || 0} kcal</Text>
              </View>

              {/* 写真プレビュー */}
              {Boolean(log.photo_url) && (
                <TouchableOpacity
                  onPress={() => onPreviewPhoto?.(log)}
                  activeOpacity={0.85}
                  style={styles.photoContainer}
                >
                  <Image
                    source={{ uri: log.photo_url! }}
                    style={styles.photoThumb}
                    resizeMode="cover"
                  />
                  <View style={styles.zoomOverlayBadge}>
                    <Ionicons name="scan-outline" size={14} color="#ffffff" />
                    <Text style={styles.zoomOverlayText}>タップで拡大</Text>
                  </View>
                </TouchableOpacity>
              )}

              {/* PFC数値 */}
              <View style={styles.pfcRow}>
                <Text style={styles.pfcItem}>P: <Text style={styles.pfcVal}>{(log.protein || 0).toFixed(1)}g</Text></Text>
                <Text style={styles.pfcItem}>F: <Text style={styles.pfcVal}>{(log.fat || 0).toFixed(1)}g</Text></Text>
                <Text style={styles.pfcItem}>C: <Text style={styles.pfcVal}>{(log.carbs || 0).toFixed(1)}g</Text></Text>
                <Text style={styles.pfcItem}>塩: <Text style={styles.pfcVal}>{(log.sodium || 0).toFixed(1)}g</Text></Text>
                {log.fiber != null && (
                  <Text style={styles.pfcItem}>繊維: <Text style={styles.pfcVal}>{log.fiber.toFixed(1)}g</Text></Text>
                )}
              </View>

              {/* メモ */}
              {Boolean(log.memo) && (
                <Text style={styles.memoText} numberOfLines={2}>💡 {log.memo}</Text>
              )}

              {/* アクションボタン */}
              <View style={styles.actionRow}>
                <TouchableOpacity style={styles.actionBtn} onPress={() => onEditMeal(log)}>
                  <Text style={styles.actionBtnText}>✏️ 編集</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.actionBtn, styles.deleteBtn]}
                  onPress={() => onDeleteMeal(log.id)}
                >
                  <Text style={styles.deleteBtnText}>🗑️ 削除</Text>
                </TouchableOpacity>

                {showGroupDelete && (
                  <TouchableOpacity
                    style={[styles.actionBtn, styles.groupDeleteBtn]}
                    onPress={() =>
                      onDeletePresetGroup!(log.preset_log_group_id!, log.preset_name || undefined)
                    }
                  >
                    <Text style={styles.groupDeleteBtnText}>
                      {isRecipeLog ? '🍳 レシピ一括削除' : '🍱 セット一括削除'}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          );
        })
      )}
    </View>
  );
}

const createStyles = (colors: ReturnType<typeof useAppTheme>['colors']) => StyleSheet.create({
  container: { marginVertical: 12 },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  createPresetHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#04785724',
    borderColor: '#059669',
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  createPresetHeaderBtnText: {
    fontSize: 12,
    color: '#34d399',
    fontWeight: '700',
  },
  presetBadge: {
    backgroundColor: '#064e3b',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  presetBadgeText: {
    color: '#a7f3d0',
    fontSize: 11,
    fontWeight: 'bold',
    maxWidth: 90,
  },
  recipeBadge: {
    backgroundColor: '#78350f',
  },
  recipeBadgeText: {
    color: '#fde68a',
  },
  groupDeleteBtn: {
    backgroundColor: '#83184322',
    borderColor: '#db2777',
    borderWidth: 1,
  },
  groupDeleteBtnText: {
    fontSize: 12,
    color: '#f472b6',
    fontWeight: '700',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 44,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  searchInput: {
    flex: 1,
    color: colors.text,
    fontSize: 13,
    padding: 0,
  },
  filterBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 12,
  },
  filterTab: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterTabActive: {
    backgroundColor: '#38bdf822',
    borderColor: colors.primary,
  },
  filterTabText: {
    fontSize: 12,
    color: colors.textMuted,
    fontWeight: '600',
  },
  filterTabTextActive: {
    color: colors.primary,
    fontWeight: '700',
  },
  noMatchContainer: {
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginVertical: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  noMatchText: {
    color: colors.textMuted,
    fontSize: 13,
  },
  emptyContainer: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    marginVertical: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  emptyText: { fontSize: 15, fontWeight: '700', color: colors.text, marginBottom: 6 },
  emptySubText: { fontSize: 12, color: colors.textMuted, textAlign: 'center', lineHeight: 18 },
  logCard: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  typeBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, marginRight: 8 },
  typeBadgeText: { fontSize: 12, fontWeight: '700', color: '#ffffff' },
  timeText: { fontSize: 12, fontWeight: '600', color: colors.textMuted, marginRight: 8 },
  mealName: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.text },
  caloriesText: { fontSize: 15, fontWeight: '700', color: '#10b981' },
  photoContainer: {
    position: 'relative',
    marginBottom: 8,
  },
  photoThumb: {
    width: '100%',
    height: 160,
    borderRadius: 12,
    backgroundColor: colors.background,
  },
  zoomOverlayBadge: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  zoomOverlayText: {
    fontSize: 12,
    color: '#ffffff',
    fontWeight: '600',
  },
  pfcRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    backgroundColor: colors.background,
    borderRadius: 10,
    padding: 10,
    marginVertical: 6,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pfcItem: { fontSize: 12, color: colors.textMuted },
  pfcVal: { fontWeight: '700', color: colors.text },
  memoText: { fontSize: 12, color: colors.textMuted, marginTop: 4, marginBottom: 8 },
  actionRow: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 6 },
  actionBtn: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  actionBtnText: { fontSize: 12, fontWeight: '600', color: colors.textMuted },
  deleteBtn: { borderColor: '#ef444455' },
  deleteBtnText: { fontSize: 12, fontWeight: '600', color: '#f87171' },
});
