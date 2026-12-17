import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../../src/theme';
import { formatVolume } from '../../src/utils/workoutStats';
import {
  formatRoutineShortDate,
  formatSignedVolumeDelta,
  RoutineComparisonSummary,
} from '../../src/utils/routineComparison';

interface RoutineComparisonBannerProps {
  comparison: RoutineComparisonSummary;
  weightUnit: string;
  onPressDetails: () => void;
  t: (key: string, options?: any) => string;
}

export const getRoutineDeltaColor = (
  delta: number | null | undefined,
  mutedColor: string,
  successColor: string
): string => {
  if (delta === null || delta === undefined || delta === 0) return mutedColor;
  return delta > 0 ? successColor : '#f59e0b';
};

export const RoutineComparisonBanner: React.FC<RoutineComparisonBannerProps> = React.memo(({
  comparison,
  weightUnit,
  onPressDetails,
  t,
}) => {
  const { colors } = useAppTheme();
  const prevDateStr = formatRoutineShortDate(comparison.previousStartTime);
  const hasVolumeBaseline = comparison.previousTotalVolume > 0;
  const progressClamped =
    comparison.volumeProgressPercent !== null
      ? Math.min(100, Math.max(0, comparison.volumeProgressPercent))
      : 0;

  const matchedDeltaColor = getRoutineDeltaColor(
    comparison.matchedVolumeDelta,
    colors.textMuted,
    colors.success
  );

  return (
    <TouchableOpacity
      style={[styles.container, { backgroundColor: colors.card, borderColor: colors.border }]}
      onPress={onPressDetails}
      activeOpacity={0.78}
      accessibilityRole="button"
    >
      <View style={styles.topRow}>
        <View style={styles.titleRow}>
          <Ionicons name="git-compare-outline" size={16} color={colors.primary} />
          <Text style={[styles.titleText, { color: colors.text }]} numberOfLines={1}>
            {t('ui.active_workout.routine_cmp_banner_title', {
              title: comparison.previousTitle,
              date: prevDateStr,
            })}
          </Text>
        </View>
        <View style={styles.detailAction}>
          <Text style={[styles.detailText, { color: colors.primary }]}>
            {t('ui.active_workout.routine_cmp_details')}
          </Text>
          <Ionicons name="chevron-forward" size={14} color={colors.primary} />
        </View>
      </View>

      {hasVolumeBaseline ? (
        <View style={styles.metricsArea}>
          <View style={styles.metricsRow}>
            <View style={styles.metricCol}>
              <Text style={[styles.metricLabel, { color: colors.textMuted }]} numberOfLines={1}>
                {comparison.matchedVolumeDelta !== null
                  ? t('ui.active_workout.routine_cmp_matched_label')
                  : t('ui.active_workout.routine_cmp_total_progress')}
              </Text>
              {comparison.matchedVolumeDelta !== null ? (
                <Text style={[styles.metricValue, { color: matchedDeltaColor }]} numberOfLines={1}>
                  {formatSignedVolumeDelta(comparison.matchedVolumeDelta, weightUnit)}
                  {comparison.matchedVolumeDeltaPercent !== null
                    ? ` (${comparison.matchedVolumeDeltaPercent > 0 ? '+' : ''}${comparison.matchedVolumeDeltaPercent}%)`
                    : ''}
                </Text>
              ) : (
                <Text style={[styles.metricValue, { color: colors.text }]} numberOfLines={1}>
                  {t('ui.active_workout.routine_cmp_prev_baseline', {
                    volume: formatVolume(comparison.previousTotalVolume),
                    unit: weightUnit,
                    sets: comparison.previousTotalSets,
                  })}
                </Text>
              )}
            </View>

            <View style={styles.metricRightCol}>
              <Text style={[styles.metricLabel, { color: colors.textMuted, textAlign: 'right' }]} numberOfLines={1}>
                {t('ui.active_workout.routine_cmp_total_progress')}
              </Text>
              <Text style={[styles.progressText, { color: colors.text }]} numberOfLines={1}>
                {formatVolume(comparison.currentCompletedVolume)} / {formatVolume(comparison.previousTotalVolume)} {weightUnit}
                {comparison.volumeProgressPercent !== null ? ` (${comparison.volumeProgressPercent}%)` : ''}
              </Text>
            </View>
          </View>

          <View style={[styles.progressTrack, { backgroundColor: colors.border }]}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${progressClamped}%`,
                  backgroundColor:
                    (comparison.volumeProgressPercent ?? 0) >= 100 ? colors.success : colors.primary,
                },
              ]}
            />
          </View>
        </View>
      ) : (
        <View style={styles.metricsRow}>
          <Text style={[styles.metricLabel, { color: colors.textMuted }]}>
            {t('ui.active_workout.routine_cmp_summary_sets')}: {comparison.currentCompletedSets}/{comparison.currentPlannedSets} / {comparison.previousTotalSets}
          </Text>
          {comparison.previousDurationMinutes !== null && (
            <Text style={[styles.metricLabel, { color: colors.textMuted }]}>
              {t('ui.active_workout.routine_cmp_prev_date_duration', {
                date: prevDateStr,
                duration: comparison.previousDurationMinutes,
              })}
            </Text>
          )}
        </View>
      )}
    </TouchableOpacity>
  );
});

const styles = StyleSheet.create({
  container: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 12,
    minHeight: 44,
    gap: 8,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  titleText: {
    fontSize: 13,
    fontWeight: '700',
    flexShrink: 1,
  },
  detailAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  detailText: {
    fontSize: 12,
    fontWeight: '600',
  },
  metricsArea: {
    gap: 6,
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 12,
  },
  metricCol: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  metricRightCol: {
    alignItems: 'flex-end',
    flexShrink: 1,
    gap: 2,
  },
  metricLabel: {
    fontSize: 11,
  },
  metricValue: {
    fontSize: 13,
    fontWeight: '700',
  },
  progressText: {
    fontSize: 12,
    fontWeight: '600',
  },
  progressTrack: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
  },
});

RoutineComparisonBanner.displayName = 'RoutineComparisonBanner';
