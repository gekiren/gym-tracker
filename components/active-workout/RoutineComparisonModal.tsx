import React from 'react';
import { View, Text, StyleSheet, Modal, TouchableOpacity, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '../../src/theme';
import { translateExercise } from '../../src/i18n';
import { formatVolume } from '../../src/utils/workoutStats';
import {
  ExerciseRoutineComparison,
  formatDurationSecondsCompact,
  formatRoutineSetsCompact,
  formatRoutineShortDate,
  formatSignedDurationSecondsDelta,
  formatSignedVolumeDelta,
  RoutineComparisonSummary,
} from '../../src/utils/routineComparison';
import { getRoutineDeltaColor } from './RoutineComparisonBanner';

interface RoutineComparisonModalProps {
  visible: boolean;
  comparison: RoutineComparisonSummary | null;
  weightUnit: string;
  onClose: () => void;
  t: (key: string, options?: any) => string;
}

export const RoutineComparisonModal: React.FC<RoutineComparisonModalProps> = ({
  visible,
  comparison,
  weightUnit,
  onClose,
  t,
}) => {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();

  if (!comparison) return null;

  const prevDateStr = formatRoutineShortDate(comparison.previousStartTime);
  const matchedDeltaColor = getRoutineDeltaColor(
    comparison.matchedVolumeDelta,
    colors.textMuted,
    colors.success
  );

  const renderExerciseDeltaBadge = (item: ExerciseRoutineComparison) => {
    if (item.status === 'new_in_current') {
      return (
        <View style={[styles.badge, { borderColor: colors.primary }]}>
          <Text style={[styles.badgeText, { color: colors.primary }]}>
            {t('ui.active_workout.routine_cmp_status_new')}
          </Text>
        </View>
      );
    }
    if (item.status === 'only_in_previous') {
      return (
        <View style={[styles.badge, { borderColor: colors.border }]}>
          <Text style={[styles.badgeText, { color: colors.textMuted }]}>
            {t('ui.active_workout.routine_cmp_status_removed')}
          </Text>
        </View>
      );
    }
    if (!item.hasCurrentCompleted) {
      return (
        <View style={[styles.badge, { borderColor: colors.border }]}>
          <Text style={[styles.badgeText, { color: colors.textMuted }]}>
            {t('ui.active_workout.routine_cmp_status_pending')}
          </Text>
        </View>
      );
    }

    if (item.isAerobicOrTreadmill && item.workSecondsDelta !== null) {
      const color = getRoutineDeltaColor(item.workSecondsDelta, colors.textMuted, colors.success);
      return (
        <Text style={[styles.deltaValueText, { color }]}>
          {formatSignedDurationSecondsDelta(item.workSecondsDelta)}
        </Text>
      );
    }

    if (item.volumeDelta !== null) {
      const color = getRoutineDeltaColor(item.volumeDelta, colors.textMuted, colors.success);
      return (
        <View style={styles.deltaBadgesCol}>
          <Text style={[styles.deltaValueText, { color }]}>
            {formatSignedVolumeDelta(item.volumeDelta, weightUnit)}
            {item.volumeDeltaPercent !== null
              ? ` (${item.volumeDeltaPercent > 0 ? '+' : ''}${item.volumeDeltaPercent}%)`
              : ''}
          </Text>
          {item.effective1RmDelta !== null && item.effective1RmDelta !== 0 && (
            <Text
              style={[
                styles.deltaSubText,
                { color: getRoutineDeltaColor(item.effective1RmDelta, colors.textMuted, colors.success) },
              ]}
            >
              {t('ui.active_workout.routine_cmp_1rm_badge', {
                delta: `${item.effective1RmDelta > 0 ? '+' : ''}${item.effective1RmDelta}${weightUnit}`,
              })}
            </Text>
          )}
        </View>
      );
    }

    return null;
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.background,
              borderColor: colors.border,
              paddingBottom: Math.max(16, insets.bottom),
            },
          ]}
        >
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[styles.modalTitle, { color: colors.text }]} numberOfLines={1}>
                {t('ui.active_workout.routine_cmp_modal_title')}
              </Text>
              <Text style={[styles.modalSubtitle, { color: colors.textMuted }]} numberOfLines={1}>
                {comparison.previousTitle} ・{' '}
                {comparison.previousDurationMinutes !== null
                  ? t('ui.active_workout.routine_cmp_prev_date_duration', {
                      date: prevDateStr,
                      duration: comparison.previousDurationMinutes,
                    })
                  : t('ui.active_workout.routine_cmp_prev_date_only', { date: prevDateStr })}
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityLabel={t('ui.common.close')}
            >
              <Ionicons name="close" size={24} color={colors.text} />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
            {/* Top Summary Cards */}
            <View style={styles.summaryGrid}>
              <View style={[styles.summaryCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Text style={[styles.summaryLabel, { color: colors.textMuted }]}>
                  {t('ui.active_workout.routine_cmp_summary_matched')}
                </Text>
                <Text style={[styles.summaryValue, { color: matchedDeltaColor }]} numberOfLines={1}>
                  {comparison.matchedVolumeDelta !== null
                    ? formatSignedVolumeDelta(comparison.matchedVolumeDelta, weightUnit)
                    : '-'}
                </Text>
                {comparison.matchedVolumeDeltaPercent !== null && (
                  <Text style={[styles.summarySub, { color: matchedDeltaColor }]}>
                    {comparison.matchedVolumeDeltaPercent > 0 ? '+' : ''}
                    {comparison.matchedVolumeDeltaPercent}%
                  </Text>
                )}
              </View>

              <View style={[styles.summaryCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Text style={[styles.summaryLabel, { color: colors.textMuted }]}>
                  {t('ui.active_workout.routine_cmp_summary_total')}
                </Text>
                <Text style={[styles.summaryValue, { color: colors.text }]} numberOfLines={1}>
                  {formatVolume(comparison.currentCompletedVolume)} {weightUnit}
                </Text>
                <Text style={[styles.summarySub, { color: colors.textMuted }]} numberOfLines={1}>
                  / {formatVolume(comparison.previousTotalVolume)} {weightUnit}
                  {comparison.volumeProgressPercent !== null ? ` (${comparison.volumeProgressPercent}%)` : ''}
                </Text>
              </View>

              <View style={[styles.summaryCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Text style={[styles.summaryLabel, { color: colors.textMuted }]}>
                  {t('ui.active_workout.routine_cmp_summary_sets')}
                </Text>
                <Text style={[styles.summaryValue, { color: colors.text }]} numberOfLines={1}>
                  {comparison.currentCompletedSets} / {comparison.currentPlannedSets}
                </Text>
                <Text style={[styles.summarySub, { color: colors.textMuted }]}>
                  {t('ui.active_workout.routine_cmp_prev_label', { date: prevDateStr })}: {comparison.previousTotalSets}
                </Text>
              </View>
            </View>

            {/* Exercise Breakdown */}
            <View style={styles.listContainer}>
              {comparison.exerciseComparisons.map((item) => (
                <View
                  key={item.key}
                  style={[styles.exCard, { backgroundColor: colors.card, borderColor: colors.border }]}
                >
                  <View style={styles.exHeader}>
                    <Text style={[styles.exTitle, { color: colors.primary }]} numberOfLines={1}>
                      {translateExercise(item.exerciseName)}
                    </Text>
                    {renderExerciseDeltaBadge(item)}
                  </View>

                  {item.previousExercise && (
                    <View style={styles.compareLine}>
                      <Text style={[styles.compareLabel, { color: colors.textMuted }]}>
                        {t('ui.active_workout.routine_cmp_prev_label', { date: prevDateStr })}
                      </Text>
                      <Text style={[styles.compareSets, { color: colors.textMuted }]} numberOfLines={2}>
                        {formatRoutineSetsCompact(item.previousExercise.sets, item.isAerobicOrTreadmill, 6)}
                      </Text>
                      <Text style={[styles.compareTotal, { color: colors.textMuted }]}>
                        {item.isAerobicOrTreadmill
                          ? formatDurationSecondsCompact(item.previousWorkSeconds)
                          : `${formatVolume(item.previousVolume)} ${weightUnit}`}
                      </Text>
                    </View>
                  )}

                  {item.status !== 'only_in_previous' && (
                    <View style={styles.compareLine}>
                      <Text style={[styles.compareLabel, { color: colors.text }]}>
                        {t('ui.active_workout.routine_cmp_curr_label')}
                      </Text>
                      <Text
                        style={[
                          styles.compareSets,
                          { color: item.hasCurrentCompleted ? colors.text : colors.textMuted },
                        ]}
                        numberOfLines={2}
                      >
                        {item.hasCurrentCompleted
                          ? formatRoutineSetsCompact(item.currentCompletedSets, item.isAerobicOrTreadmill, 6)
                          : t('ui.active_workout.routine_cmp_unrecorded')}
                      </Text>
                      <Text style={[styles.compareTotal, { color: colors.text }]}>
                        {item.hasCurrentCompleted
                          ? item.isAerobicOrTreadmill
                            ? formatDurationSecondsCompact(item.currentWorkSeconds)
                            : `${formatVolume(item.currentVolume)} ${weightUnit}`
                          : '-'}
                      </Text>
                    </View>
                  )}

                  {item.previousExercise?.notes ? (
                    <Text style={[styles.prevNotes, { color: colors.textMuted }]} numberOfLines={2}>
                      {t('ui.active_workout.routine_cmp_note_prefix')}
                      {item.previousExercise.notes}
                    </Text>
                  ) : null}
                </View>
              ))}
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '86%',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    gap: 12,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: 'bold',
  },
  modalSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  closeBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 24,
  },
  summaryGrid: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  summaryCard: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    gap: 2,
  },
  summaryLabel: {
    fontSize: 11,
  },
  summaryValue: {
    fontSize: 14,
    fontWeight: '700',
    marginTop: 2,
  },
  summarySub: {
    fontSize: 11,
  },
  listContainer: {
    gap: 10,
  },
  exCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  exHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  exTitle: {
    fontSize: 15,
    fontWeight: '700',
    flex: 1,
  },
  deltaBadgesCol: {
    alignItems: 'flex-end',
  },
  deltaValueText: {
    fontSize: 13,
    fontWeight: '700',
  },
  deltaSubText: {
    fontSize: 11,
    fontWeight: '600',
  },
  badge: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  compareLine: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  compareLabel: {
    width: 72,
    fontSize: 11,
    fontWeight: '600',
  },
  compareSets: {
    flex: 1,
    fontSize: 12,
    lineHeight: 16,
  },
  compareTotal: {
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'right',
    minWidth: 60,
  },
  prevNotes: {
    fontSize: 11,
    fontStyle: 'italic',
    marginTop: 2,
  },
});
