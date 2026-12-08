import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useAppTheme } from '../../src/theme';
import { ElapsedTimerHeader } from './ElapsedTimerHeader';
import { HeartRateHeaderBadge } from './HeartRateHeaderBadge';

interface ActiveWorkoutHeaderRightProps {
  restTimerActive: boolean;
  isSaving: boolean;
  t: (key: string) => string;
  onManualTimer: () => void;
  onFinish: () => void;
}

export const ActiveWorkoutHeaderRight: React.FC<ActiveWorkoutHeaderRightProps> = React.memo(({
  restTimerActive,
  isSaving,
  t,
  onManualTimer,
  onFinish,
}) => {
  const { colors } = useAppTheme();

  return (
    <View style={styles.container}>
      <TouchableOpacity
        onPress={() => router.push('/rm-calculator')}
        style={styles.calcBtn}
        hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
        accessibilityLabel={t('ui.accessibility.rm_calculator')}
      >
        <Ionicons name="calculator-outline" size={24} color={colors.primary} />
      </TouchableOpacity>
      {!restTimerActive && (
        <TouchableOpacity
          onPress={onManualTimer}
          style={styles.iconBtn}
          hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
          accessibilityLabel={t('ui.accessibility.timer_setting')}
        >
          <Ionicons name="timer-outline" size={24} color={colors.primary} />
        </TouchableOpacity>
      )}
      <TouchableOpacity
        disabled={isSaving}
        onPress={onFinish}
        hitSlop={{ top: 6, bottom: 6, left: 4, right: 6 }}
        style={[styles.finishBtn, { backgroundColor: colors.primary, opacity: isSaving ? 0.5 : 1 }]}
      >
        <Text style={styles.finishBtnText}>{t('ui.active_workout.finish')}</Text>
      </TouchableOpacity>
    </View>
  );
});

interface ActiveWorkoutHeaderLeftProps {
  isWorkoutStarted: boolean;
  startTime: string | null;
  t: (key: string) => string;
  onBack: () => void;
  onOpenHeartRate: () => void;
}

export const ActiveWorkoutHeaderLeft: React.FC<ActiveWorkoutHeaderLeftProps> = React.memo(({
  isWorkoutStarted,
  startTime,
  t,
  onBack,
  onOpenHeartRate,
}) => {
  const { colors } = useAppTheme();

  return (
    <View style={styles.leftContainer}>
      <TouchableOpacity
        onPress={onBack}
        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
        style={[styles.backBtn, { backgroundColor: colors.primary }]}
      >
        <Text style={styles.backBtnText}>{t('ui.common.back')}</Text>
      </TouchableOpacity>
      <HeartRateHeaderBadge onPress={onOpenHeartRate} />
      {isWorkoutStarted && (
        <ElapsedTimerHeader startTime={startTime} style={[styles.headerTimeText, { color: colors.text }]} />
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  leftContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 8,
    gap: 8,
  },
  headerTimeText: {
    fontSize: 15,
    fontWeight: '600',
  },
  calcBtn: {
    width: 36,
    height: 36,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 4,
    marginRight: 4,
    borderRadius: 8,
  },
  iconBtn: {
    width: 36,
    height: 36,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 4,
    borderRadius: 8,
  },
  finishBtn: {
    marginLeft: 4,
    marginRight: 8,
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  finishBtnText: {
    color: '#ffffff',
    fontWeight: 'bold',
  },
  backBtn: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  backBtnText: {
    color: '#ffffff',
    fontWeight: 'bold',
  },
});

ActiveWorkoutHeaderRight.displayName = 'ActiveWorkoutHeaderRight';
ActiveWorkoutHeaderLeft.displayName = 'ActiveWorkoutHeaderLeft';
