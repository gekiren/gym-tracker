import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import { TouchableOpacity as GHTouchableOpacity } from 'react-native-gesture-handler';
import Reanimated, { useAnimatedStyle, SharedValue } from 'react-native-reanimated';
import { useAppTheme } from '../../src/theme';
import { translateExercise } from '../../src/i18n';
import { SetInputRow } from './SetInputRow';
import { StanceModalTarget } from '../../src/hooks/useActiveWorkout';
import { isBarbellEquipment, isTreadmillExercise } from '../../src/utils/exerciseUtils';
import { calculateEffective1RM, formatVolume, roundVolume } from '../../src/utils/workoutStats';
import {
  ExerciseRoutineComparison,
  formatDurationSecondsCompact,
  formatRoutineSetsCompact,
  formatSignedDurationSecondsDelta,
  formatSignedVolumeDelta,
} from '../../src/utils/routineComparison';
import { getRoutineDeltaColor } from './RoutineComparisonBanner';

interface ActiveExerciseCardProps {
  ex: any;
  t: (key: string, options?: any) => string;
  settings: any;
  startTime: string | null;
  expandedNotes: boolean;
  exerciseComparison?: ExerciseRoutineComparison | null;
  previousRoutineDate?: string;
  onOpenRoutineComparison?: () => void;
  onToggleNotes: (exId: string) => void;
  onUpdateNotes: (exId: string, notes: string) => void;
  onDeleteExercise: (ex: any) => void;
  onOpenStanceModal: (target: StanceModalTarget) => void;
  onAddSet: (exId: string) => void;
  onUpdateSet: (exId: string, setId: string, updates: any) => void;
  onToggleSetComplete: (exId: string, setId: string) => void;
  onToggleSetWarmup?: (exId: string, setId: string) => void;
  onRemoveSet: (exId: string, setId: string) => void;
  onSetActiveSetForCalc: (target: { exId: string; setId: string } | null) => void;
  onOpenPlateCalc: (ex: any) => void;
  calculateRM: (weight: number | null, reps: number | null) => number | null;
}

const CardDeleteActionLeft = ({ drag, onPress }: { drag: SharedValue<number>; onPress: () => void }) => {
  const styleAnimation = useAnimatedStyle(() => ({
    transform: [{ translateX: drag.value - 80 }],
  }));
  return (
    <View style={{ width: 80 }}>
      <Reanimated.View style={[styleAnimation, { flex: 1 }]}>
        <GHTouchableOpacity style={styles.deleteAction} onPress={onPress}>
          <Ionicons name="trash-outline" size={24} color="#fff" />
        </GHTouchableOpacity>
      </Reanimated.View>
    </View>
  );
};

const CardDeleteActionRight = ({ drag, onPress }: { drag: SharedValue<number>; onPress: () => void }) => {
  const styleAnimation = useAnimatedStyle(() => ({
    transform: [{ translateX: drag.value + 80 }],
  }));
  return (
    <View style={{ width: 80 }}>
      <Reanimated.View style={[styleAnimation, { flex: 1 }]}>
        <GHTouchableOpacity style={styles.deleteAction} onPress={onPress}>
          <Ionicons name="trash-outline" size={24} color="#fff" />
        </GHTouchableOpacity>
      </Reanimated.View>
    </View>
  );
};

export const ActiveExerciseCard: React.FC<ActiveExerciseCardProps> = React.memo(({
  ex,
  t,
  settings,
  startTime,
  expandedNotes,
  exerciseComparison,
  previousRoutineDate,
  onOpenRoutineComparison,
  onToggleNotes,
  onUpdateNotes,
  onDeleteExercise,
  onOpenStanceModal,
  onAddSet,
  onUpdateSet,
  onToggleSetComplete,
  onToggleSetWarmup,
  onRemoveSet,
  onSetActiveSetForCalc,
  onOpenPlateCalc,
  calculateRM,
}) => {
  const { colors } = useAppTheme();

  const exerciseNameText = translateExercise(ex.name);
  const isLongName = exerciseNameText.length > 13;
  const isBarbell = isBarbellEquipment(ex.equipment);
  const isAerobicOrTreadmill = ex.muscle_group === '有酸素' || isTreadmillExercise(ex.name);
  const warmupEnabled = !!settings.warmupEnabled;
  const showVolume = ex.muscle_group !== '有酸素' && !!settings.displayFields?.showVolume;
  const totalVolume = showVolume
    ? roundVolume(
        ex.sets.reduce((sum: number, s: any) => {
          if (!s.is_completed) return sum;
          if (warmupEnabled && s.is_warmup) return sum;
          const bw = ex.equipment === '自重' && settings.bodyWeight ? settings.bodyWeight : 0;
          return sum + ((s.weight || 0) + bw) * (s.reps || 0);
        }, 0)
      )
    : 0;

  const showEffective1RM = !!settings.effective1RmEnabled && !isAerobicOrTreadmill;
  const completedEffective1RM = showEffective1RM
    ? calculateEffective1RM(
        ex.sets
          .filter((s: any) => s.is_completed && !(warmupEnabled && s.is_warmup))
          .map((s: any) => ({ weight: s.weight, reps: s.reps }))
      )
    : null;
  const plannedEffective1RM = showEffective1RM
    ? calculateEffective1RM(
        ex.sets
          .filter((s: any) => !(warmupEnabled && s.is_warmup))
          .map((s: any) => ({
            weight: s.weight ?? s.prev_weight ?? null,
            reps: s.reps ?? s.prev_reps ?? null,
          }))
      )
    : null;

  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Swipeable
        renderLeftActions={(progress, drag) => <CardDeleteActionLeft drag={drag} onPress={() => onDeleteExercise(ex)} />}
        renderRightActions={(progress, drag) => <CardDeleteActionRight drag={drag} onPress={() => onDeleteExercise(ex)} />}
        friction={2}
        leftThreshold={40}
        rightThreshold={40}
      >
        <View style={{ backgroundColor: colors.card, paddingTop: 0, paddingBottom: 2 }}>
          <View style={styles.headerRow}>
            <View style={{ flex: 1, minWidth: 0, paddingRight: 8 }}>
              <GHTouchableOpacity
                onPress={() => {
                  const targetId = ex.exercise_id || ex.id;
                  if (typeof targetId === 'string' && targetId.includes('-')) {
                    console.warn('Cannot navigate to exercise details: exercise_id is missing (received UUID).');
                    return;
                  }
                  router.push({ pathname: '/exercise/[id]', params: { id: String(targetId), _t: Date.now() } } as any);
                }}
                onLongPress={() => onDeleteExercise(ex)}
                delayLongPress={500}
                style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 2, minHeight: 36 }}
              >
                <Text
                  style={[styles.exerciseTitle, { color: colors.primary }, isLongName && { fontSize: 15 }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit={isLongName}
                  minimumFontScale={0.85}
                >
                  {exerciseNameText}
                </Text>
              </GHTouchableOpacity>
            </View>
            <View style={styles.headerIcons}>
              {isBarbell && (
                <GHTouchableOpacity
                  onPress={() => onOpenPlateCalc(ex)}
                  style={styles.headerIconBtn}
                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  accessibilityLabel={t('ui.accessibility.plate_calculator')}
                >
                  <Ionicons
                    name="barbell-outline"
                    size={20}
                    color={colors.primary}
                  />
                </GHTouchableOpacity>
              )}
              <GHTouchableOpacity
                onPress={() => onToggleNotes(ex.id)}
                style={styles.headerIconBtn}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
              >
                <Ionicons
                  name={ex.notes ? 'chatbubble-ellipses' : 'chatbubble-outline'}
                  size={20}
                  color={ex.notes ? colors.primary : colors.textMuted}
                />
              </GHTouchableOpacity>
            </View>
          </View>
        </View>
      </Swipeable>

      {expandedNotes && (
        <TextInput
          style={[
            styles.exerciseNotesInput,
            { backgroundColor: colors.background, color: colors.text, borderColor: colors.border },
          ]}
          placeholder={t('ui.active_workout.exercise_notes_placeholder')}
          placeholderTextColor={colors.textMuted}
          multiline
          value={ex.notes}
          onChangeText={val => onUpdateNotes(ex.id, val)}
        />
      )}

      {exerciseComparison?.previousExercise && (
        <GHTouchableOpacity
          style={[styles.prevRoutineStrip, { backgroundColor: colors.background, borderColor: colors.border }]}
          onPress={() => onOpenRoutineComparison?.()}
          activeOpacity={0.75}
          disabled={!onOpenRoutineComparison}
        >
          <View style={styles.prevRoutineLeft}>
            <Ionicons name="time-outline" size={13} color={colors.primary} />
            <Text style={[styles.prevRoutineText, { color: colors.textMuted }]} numberOfLines={1}>
              {t('ui.active_workout.routine_cmp_inline_prev', { date: previousRoutineDate || '' })}:{' '}
              {formatRoutineSetsCompact(
                exerciseComparison.previousExercise.sets,
                exerciseComparison.isAerobicOrTreadmill,
                3
              )}
            </Text>
          </View>
          {exerciseComparison.hasCurrentCompleted ? (
            exerciseComparison.isAerobicOrTreadmill && exerciseComparison.workSecondsDelta !== null ? (
              <Text
                style={[
                  styles.prevRoutineDelta,
                  {
                    color: getRoutineDeltaColor(
                      exerciseComparison.workSecondsDelta,
                      colors.textMuted,
                      colors.success
                    ),
                  },
                ]}
              >
                {formatSignedDurationSecondsDelta(exerciseComparison.workSecondsDelta)}
              </Text>
            ) : exerciseComparison.volumeDelta !== null ? (
              <Text
                style={[
                  styles.prevRoutineDelta,
                  {
                    color: getRoutineDeltaColor(
                      exerciseComparison.volumeDelta,
                      colors.textMuted,
                      colors.success
                    ),
                  },
                ]}
              >
                {formatSignedVolumeDelta(exerciseComparison.volumeDelta, settings.weightUnit)}
              </Text>
            ) : null
          ) : (
            <Text style={[styles.prevRoutineBase, { color: colors.textMuted }]}>
              {exerciseComparison.isAerobicOrTreadmill
                ? formatDurationSecondsCompact(exerciseComparison.previousWorkSeconds)
                : `${formatVolume(exerciseComparison.previousVolume)} ${settings.weightUnit}`}
            </Text>
          )}
        </GHTouchableOpacity>
      )}

      {/* Table Header */}
      <View style={styles.tableHeader}>
        <Text
          style={[styles.th, { color: colors.textMuted, width: isTreadmillExercise(ex.name) ? 40 : ex.muscle_group === '有酸素' ? 44 : 34 }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
        >
          {t('ui.active_workout.header_set')}
        </Text>
        {isTreadmillExercise(ex.name) ? (
          <>
            <Text style={[styles.th, { color: colors.textMuted, width: 54, marginHorizontal: 2 }]} numberOfLines={1}>{t('ui.active_workout.header_speed')}</Text>
            <Text style={[styles.th, { color: colors.textMuted, width: 48, marginHorizontal: 2 }]} numberOfLines={1}>{t('ui.active_workout.header_incline')}</Text>
            <Text style={[styles.th, { color: colors.textMuted, flex: 1, textAlign: 'center' }]} numberOfLines={1}>{t('ui.active_workout.header_time')}</Text>
          </>
        ) : ex.muscle_group === '有酸素' ? (
          <Text style={[styles.th, { color: colors.textMuted, flex: 1, textAlign: 'center' }]} numberOfLines={1}>{t('ui.active_workout.header_time')}</Text>
        ) : (
          <>
            <Text style={[styles.th, { color: colors.textMuted, width: 60, marginHorizontal: 2 }]} numberOfLines={1}>
              {ex.name === 'プランク'
                ? t('ui.active_workout.header_weighted')
                : ex.equipment === '自重'
                ? `+ ${settings.weightUnit}`
                : settings.weightUnit}
            </Text>
            <Text
              style={[styles.th, { color: colors.textMuted, width: 36, marginHorizontal: 2 }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
            >
              {ex.name === 'プランク' ? t('ui.active_workout.header_seconds') : t('ui.active_workout.header_reps')}
            </Text>
            {(settings.displayFields?.showRpe || ex.name === 'プランク') && (
              <Text
                style={[styles.th, { color: colors.textMuted, width: 32, marginHorizontal: 2 }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
              >
                {ex.name === 'プランク' ? t('ui.active_workout.header_timer') : t('ui.active_workout.header_rpe')}
              </Text>
            )}
            {(settings.displayFields?.showStance !== false || settings.displayFields?.show1RM !== false || settings.displayFields?.show1RMPercent !== false) && (
              <Text
                style={[styles.th, { color: colors.textMuted, flex: 1, textAlign: 'left', paddingLeft: 6 }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
              >
                {t('ui.active_workout.header_stance_rm') || 'スタンス / 1RM'}
              </Text>
            )}
          </>
        )}
        <Text style={[styles.th, { color: colors.textMuted, width: 30 }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{t('ui.active_workout.header_record')}</Text>
      </View>

      {/* Set Rows */}
      {ex.sets.map((set: any, idx: number) => (
        <SetInputRow
          key={set.id}
          ex={ex}
          set={set}
          idx={idx}
          updateSet={onUpdateSet}
          toggleSetComplete={onToggleSetComplete}
          toggleSetWarmup={onToggleSetWarmup}
          warmupEnabled={warmupEnabled}
          removeSet={onRemoveSet}
          setActiveSetForCalc={onSetActiveSetForCalc}
          calculateRM={calculateRM}
          startTime={startTime}
          setStanceModalTarget={target => onOpenStanceModal(target as any)}
          setStanceModalVisible={() => {}}
          displayFields={settings.displayFields}
          bodyWeight={settings.bodyWeight ?? null}
          weightUnit={settings.weightUnit}
        />
      ))}

      <View style={styles.bottomRowContainer}>
        <View style={styles.bottomLeftContainer}>
          {showEffective1RM && (
            <View style={styles.effective1RmBox}>
              <Text
                style={[styles.effective1RmLine, { color: colors.textMuted }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
              >
                {t('ui.active_workout.effective_1rm_label')}:{' '}
                <Text style={[styles.effective1RmValue, { color: '#f5a623' }]}>
                  {completedEffective1RM != null ? `${completedEffective1RM}${settings.weightUnit}` : '-'}
                </Text>
              </Text>
              <Text
                style={[styles.effective1RmPlannedLine, { color: colors.textMuted }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
              >
                {t('ui.active_workout.effective_1rm_planned_label')}:{' '}
                <Text style={[styles.effective1RmPlannedValue, { color: colors.text }]}>
                  {plannedEffective1RM != null ? `${plannedEffective1RM}${settings.weightUnit}` : '-'}
                </Text>
              </Text>
            </View>
          )}
        </View>

        <GHTouchableOpacity style={styles.addSetBtn} onPress={() => onAddSet(ex.id)}>
          <Text style={[styles.addSetBtnText, { color: colors.primary }]}>{t('ui.active_workout.add_set_label')}</Text>
        </GHTouchableOpacity>

        <View style={styles.bottomRightContainer}>
          {showVolume && (
            <View style={styles.exerciseVolumeContainer}>
              <Text
                style={[styles.exerciseVolumeLabel, { color: colors.textMuted }]}
                numberOfLines={1}
              >
                {t('ui.history.volume_label')}
              </Text>
              <Text
                style={[styles.exerciseVolumeValue, { color: colors.text }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
              >
                {formatVolume(totalVolume)} {settings.weightUnit}
              </Text>
            </View>
          )}
        </View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    marginBottom: 12,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  exerciseTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginRight: 4,
    flexShrink: 1,
  },
  bottomRowContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
    minHeight: 44,
    paddingHorizontal: 2,
  },
  bottomLeftContainer: {
    flex: 1,
    minWidth: 0,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  effective1RmBox: {
    maxWidth: '100%',
    gap: 2,
  },
  effective1RmLine: {
    fontSize: 11,
    textAlign: 'left',
  },
  effective1RmValue: {
    fontSize: 11,
    fontWeight: 'bold',
  },
  effective1RmPlannedLine: {
    fontSize: 11,
    textAlign: 'left',
  },
  effective1RmPlannedValue: {
    fontSize: 11,
    fontWeight: '600',
  },
  bottomRightContainer: {
    flex: 1,
    minWidth: 0,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  exerciseVolumeContainer: {
    alignItems: 'flex-end',
    justifyContent: 'center',
    maxWidth: '100%',
    gap: 2,
    paddingRight: 2,
  },
  exerciseVolumeLabel: {
    fontSize: 11,
    textAlign: 'right',
  },
  exerciseVolumeValue: {
    fontSize: 12,
    fontWeight: 'bold',
    textAlign: 'right',
  },
  headerIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  headerIconBtn: {
    minWidth: 40,
    minHeight: 40,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 8,
  },
  exerciseNotesInput: {
    borderRadius: 8,
    borderWidth: 1,
    padding: 12,
    marginBottom: 12,
    fontSize: 13,
    minHeight: 44,
    textAlignVertical: 'top',
  },
  prevRoutineStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginBottom: 10,
  },
  prevRoutineLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flex: 1,
    minWidth: 0,
  },
  prevRoutineText: {
    fontSize: 11,
    flexShrink: 1,
  },
  prevRoutineDelta: {
    fontSize: 11,
    fontWeight: '700',
  },
  prevRoutineBase: {
    fontSize: 11,
    fontWeight: '600',
  },
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  th: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '600',
    textAlign: 'center',
    textAlignVertical: 'center',
    includeFontPadding: false,
  },
  addSetBtn: {
    minHeight: 44,
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  addSetBtnText: {
    fontSize: 16,
    fontWeight: '600',
  },
  deleteAction: {
    backgroundColor: '#ff4444',
    justifyContent: 'center',
    alignItems: 'center',
    width: 80,
    height: '100%',
  },
});

ActiveExerciseCard.displayName = 'ActiveExerciseCard';
