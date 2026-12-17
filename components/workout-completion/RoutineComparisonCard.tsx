import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../../src/theme';
import { translateExercise } from '../../src/i18n';
import { formatVolume } from '../../src/utils/workoutStats';
import {
  formatRoutineShortDate,
  formatSignedDurationSecondsDelta,
  formatSignedVolumeDelta,
  RoutineComparisonSummary,
} from '../../src/utils/routineComparison';
import { getRoutineDeltaColor } from '../active-workout/RoutineComparisonBanner';

interface RoutineComparisonCardProps {
  comparison: RoutineComparisonSummary;
  weightUnit: string;
  t: (key: string, options?: any) => string;
}

export const RoutineComparisonCard: React.FC<RoutineComparisonCardProps> = React.memo(({
  comparison,
  weightUnit,
  t,
}) => {
  const { colors } = useAppTheme();
  const prevDateStr = formatRoutineShortDate(comparison.previousStartTime);
  const volumeDeltaColor = getRoutineDeltaColor(comparison.volumeDelta, colors.textMuted, colors.success);
  const totalPct =
    comparison.previousTotalVolume > 0
      ? Math.round((comparison.volumeDelta / comparison.previousTotalVolume) * 1000) / 10
      : null;

  const matchedExercises = comparison.exerciseComparisons.filter(
    (e) => e.status === 'matched' && e.hasCurrentCompleted
  );

  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Ionicons name="git-compare-outline" size={18} color={colors.primary} />
          <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
            {t('ui.active_workout.routine_cmp_completion_title')}
          </Text>
        </View>
        <Text style={[styles.subtitle, { color: colors.textMuted }]}>
          {t('ui.active_workout.routine_cmp_prev_date_only', { date: prevDateStr })}
        </Text>
      </View>

      <View style={styles.summaryRow}>
        <View style={styles.summaryBlock}>
          <Text style={[styles.label, { color: colors.textMuted }]}>
            {t('ui.active_workout.routine_cmp_summary_total')}
          </Text>
          <Text style={[styles.mainDelta, { color: volumeDeltaColor }]}>
            {formatSignedVolumeDelta(comparison.volumeDelta, weightUnit)}
            {totalPct !== null ? ` (${totalPct > 0 ? '+' : ''}${totalPct}%)` : ''}
          </Text>
          <Text style={[styles.subText, { color: colors.textMuted }]}>
            {formatVolume(comparison.currentCompletedVolume)} / {formatVolume(comparison.previousTotalVolume)} {weightUnit}
          </Text>
        </View>

        {comparison.durationDeltaMinutes !== null && (
          <View style={[styles.summaryBlock, { alignItems: 'flex-end' }]}>
            <Text style={[styles.label, { color: colors.textMuted }]}>
              {t('ui.history.duration_label')}
            </Text>
            <Text
              style={[
                styles.mainDelta,
                {
                  color:
                    comparison.durationDeltaMinutes < 0
                      ? colors.success
                      : comparison.durationDeltaMinutes > 0
                        ? '#f59e0b'
                        : colors.textMuted,
                },
              ]}
            >
              {comparison.durationDeltaMinutes < 0
                ? t('ui.active_workout.routine_cmp_duration_diff_faster', {
                    min: Math.abs(comparison.durationDeltaMinutes),
                  })
                : comparison.durationDeltaMinutes > 0
                  ? t('ui.active_workout.routine_cmp_duration_diff_slower', {
                      min: comparison.durationDeltaMinutes,
                    })
                  : t('ui.active_workout.routine_cmp_duration_diff_same')}
            </Text>
            <Text style={[styles.subText, { color: colors.textMuted }]}>
              {comparison.currentDurationMinutes} / {comparison.previousDurationMinutes} {t('ui.common.min_unit')}
            </Text>
          </View>
        )}
      </View>

      {matchedExercises.length > 0 && (
        <View style={[styles.exList, { borderTopColor: colors.border }]}>
          {matchedExercises.map((ex) => {
            const deltaText =
              ex.isAerobicOrTreadmill && ex.workSecondsDelta !== null
                ? formatSignedDurationSecondsDelta(ex.workSecondsDelta)
                : ex.volumeDelta !== null
                  ? formatSignedVolumeDelta(ex.volumeDelta, weightUnit)
                  : '-';
            const deltaNum = ex.isAerobicOrTreadmill ? ex.workSecondsDelta : ex.volumeDelta;
            const color = getRoutineDeltaColor(deltaNum, colors.textMuted, colors.success);

            return (
              <View key={ex.key} style={styles.exRow}>
                <Text style={[styles.exName, { color: colors.text }]} numberOfLines={1}>
                  {translateExercise(ex.exerciseName)}
                </Text>
                <Text style={[styles.exDelta, { color }]}>{deltaText}</Text>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginBottom: 20,
    gap: 12,
  },
  header: {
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
  title: {
    fontSize: 15,
    fontWeight: '700',
    flexShrink: 1,
  },
  subtitle: {
    fontSize: 12,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  summaryBlock: {
    flex: 1,
    gap: 2,
  },
  label: {
    fontSize: 11,
  },
  mainDelta: {
    fontSize: 16,
    fontWeight: '700',
  },
  subText: {
    fontSize: 12,
  },
  exList: {
    borderTopWidth: 1,
    paddingTop: 10,
    gap: 6,
  },
  exRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  exName: {
    fontSize: 13,
    flex: 1,
  },
  exDelta: {
    fontSize: 13,
    fontWeight: '700',
  },
});

RoutineComparisonCard.displayName = 'RoutineComparisonCard';
