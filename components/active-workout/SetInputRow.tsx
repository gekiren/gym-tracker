import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { View, Text, TextInput, TouchableOpacity, Pressable, Alert, StyleSheet, Keyboard, Modal, Vibration } from 'react-native';
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import { TouchableOpacity as GHTouchableOpacity } from 'react-native-gesture-handler';
import Reanimated, { useAnimatedStyle, SharedValue } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '../../src/theme';
import { translateStance } from '../../src/i18n';
import { TimerButton } from './TimerButton';
import { CompactSwipeableInput } from './CompactSwipeableInput';
import { isTreadmillExercise } from '../../src/utils/exerciseUtils';
import {
  calculatePercentOf1RM,
  hasEnteredWeightForPercent,
  isPercent1RMEligibleExercise,
  normalizeStanceKey,
} from '../../src/utils/oneRmUtils';
import { getDisplaySetLabel } from '../../src/utils/warmupUtils';
import {
  calculateRemainingSeconds,
  calculateActualWorkSeconds,
  formatTimerDisplay,
} from '../../src/utils/treadmillTimerUtils';

const RPE_ALLOWED_VALUES = [0, 6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10];

interface SetInputRowProps {
  ex: any;
  set: any;
  idx: number;
  updateSet: (exId: string, setId: string, values: any) => void;
  toggleSetComplete: (exId: string, setId: string) => void;
  toggleSetWarmup?: (exId: string, setId: string) => void;
  warmupEnabled?: boolean;
  removeSet: (exId: string, setId: string) => void;
  setActiveSetForCalc: (val: { exId: string; setId: string } | null) => void;
  calculateRM: (weight: number | null, reps: number | null) => number | null;
  startTime: string | null;
  setStanceModalTarget: (val: { type: 'set'; exId: string; setId?: string; currentValue: string | null } | null) => void;
  setStanceModalVisible: (visible: boolean) => void;
  displayFields: any;
  bodyWeight?: number | null;
  weightUnit?: string;
}

const RowDeleteActionLeft = ({ drag, onPress }: { drag: SharedValue<number>; onPress: () => void }) => {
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

const RowDeleteActionRight = ({ drag, onPress }: { drag: SharedValue<number>; onPress: () => void }) => {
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
export function SetInputRow({
  ex,
  set,
  idx,
  updateSet,
  toggleSetComplete,
  toggleSetWarmup,
  warmupEnabled = false,
  removeSet,
  setActiveSetForCalc,
  calculateRM,
  startTime,
  setStanceModalTarget,
  setStanceModalVisible,
  displayFields,
  bodyWeight = null,
  weightUnit = 'kg'
}: SetInputRowProps) {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const isAerobic = ex.muscle_group === '有酸素';
  const isTreadmill = isTreadmillExercise(ex.name);

  const [localWeight, setLocalWeight] = useState(set.weight != null ? String(set.weight) : '');
  const [localReps, setLocalReps] = useState(set.reps != null ? String(set.reps) : '');
  const [localRpe, setLocalRpe] = useState(set.rpe != null ? String(set.rpe) : '');

  // トレッドミル用 state
  const [localSpeed, setLocalSpeed] = useState(set.speed != null ? String(set.speed) : '');
  const [localIncline, setLocalIncline] = useState(set.incline != null ? String(set.incline) : '');
  const [speedSel, setSpeedSel] = useState<{ start: number; end: number } | undefined>(undefined);
  const [inclineSel, setInclineSel] = useState<{ start: number; end: number } | undefined>(undefined);
  const speedInputRef = useRef<any>(null);
  const inclineInputRef = useRef<any>(null);
  const originalSpeedRef = useRef<string>('');
  const originalInclineRef = useRef<string>('');

  // 手動時間編集モーダル用 state
  const [timeModalVisible, setTimeModalVisible] = useState(false);
  const [manualMinutes, setManualMinutes] = useState('');
  const [manualSeconds, setManualSeconds] = useState('');

  // 入力欄のスワイプ中に親の行削除スワイプが誤動作・横取りするのをネイティブレベルで防止
  const weightPanRef = useRef<any>(null);
  const repsPanRef = useRef<any>(null);
  const rpePanRef = useRef<any>(null);
  const speedPanRef = useRef<any>(null);
  const inclinePanRef = useRef<any>(null);

  const externalGesturesToFail = useMemo(() => [
    weightPanRef,
    repsPanRef,
    rpePanRef,
    speedPanRef,
    inclinePanRef,
  ], []);

  const [weightSel, setWeightSel] = useState<{ start: number; end: number } | undefined>(undefined);
  const [repsSel, setRepsSel] = useState<{ start: number; end: number } | undefined>(undefined);
  const [rpeSel, setRpeSel] = useState<{ start: number; end: number } | undefined>(undefined);
  const repsInputRef = useRef<any>(null);
  const rpeInputRef = useRef<any>(null);
  const originalWeightRef = useRef<string>('');
  const originalRepsRef = useRef<string>('');
  const originalRpeRef = useRef<string>('');

  // 有酸素ストップウォッチ state
  const [swRunning, setSwRunning] = useState(false);
  const [swElapsed, setSwElapsed] = useState(set.work_seconds != null ? set.work_seconds : 0);
  const [swStartTs, setSwStartTs] = useState<number | null>(null);

  // トレッドミル カウントダウン state
  const [timerMode, setTimerMode] = useState<'countup' | 'countdown'>('countup');
  const [countdownTarget, setCountdownTarget] = useState<number>(0);
  const [countdownRemaining, setCountdownRemaining] = useState<number>(0);
  const [modalTimerMode, setModalTimerMode] = useState<'countup' | 'countdown'>('countup');

  useEffect(() => {
    if (!isAerobic && !isTreadmill) return;
    if (!swRunning) return;

    if (isTreadmill && timerMode === 'countdown') {
      const iv = setInterval(() => {
        const elapsed = Math.floor((Date.now() - (swStartTs ?? Date.now())) / 1000);
        const rem = calculateRemainingSeconds(countdownTarget, elapsed);
        setCountdownRemaining(rem);
        if (rem <= 0) {
          setSwRunning(false);
          try {
            Vibration.vibrate([0, 500, 200, 500]);
          } catch (e) {}
          updateSet(ex.id, set.id, { work_seconds: countdownTarget });
          setSwElapsed(countdownTarget);
        }
      }, 500);
      return () => clearInterval(iv);
    }

    const iv = setInterval(() => {
      setSwElapsed(Math.floor((Date.now() - (swStartTs ?? Date.now())) / 1000));
    }, 500);
    return () => clearInterval(iv);
  }, [swRunning, swStartTs, isAerobic, isTreadmill, timerMode, countdownTarget, ex.id, set.id, updateSet]);

  const formatAerobicTime = (secs: number) => {
    return formatTimerDisplay(secs);
  };

  // 外部からの更新（プレート計算アプリなどでストアから値が変わった場合）を検知して同期
  useEffect(() => {
    if (weightSel !== undefined) return;
    if (set.weight != null) {
      const currentLocalFloat = parseFloat(localWeight.replace(',', '.'));
      if (currentLocalFloat !== set.weight) setLocalWeight(String(set.weight));
    } else {
      setLocalWeight('');
    }
  }, [set.weight]);

  useEffect(() => {
    if (repsSel !== undefined) return;
    if (set.reps != null) {
      if (parseInt(localReps, 10) !== set.reps) setLocalReps(String(set.reps));
    } else {
      setLocalReps('');
    }
  }, [set.reps]);

  useEffect(() => {
    if (rpeSel !== undefined) return;
    if (set.rpe != null) {
      const currentLocalRpeFloat = parseFloat(localRpe.replace(',', '.'));
      if (currentLocalRpeFloat !== set.rpe) setLocalRpe(String(set.rpe));
    } else {
      setLocalRpe('');
    }
  }, [set.rpe]);

  useEffect(() => {
    if (speedSel !== undefined) return;
    if (set.speed != null) {
      const currentLocalSpeedFloat = parseFloat(localSpeed.replace(',', '.'));
      if (currentLocalSpeedFloat !== set.speed) setLocalSpeed(String(set.speed));
    } else {
      setLocalSpeed('');
    }
  }, [set.speed]);

  useEffect(() => {
    if (inclineSel !== undefined) return;
    if (set.incline != null) {
      const currentLocalInclineFloat = parseFloat(localIncline.replace(',', '.'));
      if (currentLocalInclineFloat !== set.incline) setLocalIncline(String(set.incline));
    } else {
      setLocalIncline('');
    }
  }, [set.incline]);

  const safeParseFloat = (val: string): number | null => {
    if (!val || val === '.' || val === ',') return null;
    const num = parseFloat(val.replace(',', '.'));
    return isNaN(num) ? null : num;
  };

  const safeParseInt = (val: string): number | null => {
    if (!val) return null;
    const num = parseInt(val, 10);
    return isNaN(num) ? null : num;
  };

  const handleWeightChange = (val: string) => {
    if (val === '' || /^\d{0,3}([.,]\d{0,1})?$/.test(val)) {
      setLocalWeight(val);
      setWeightSel(undefined);
      updateSet(ex.id, set.id, { weight: safeParseFloat(val) });
    }
  };

  const handleSpeedChange = (val: string) => {
    if (val === '' || /^\d{0,2}([.,]\d{0,1})?$/.test(val)) {
      setLocalSpeed(val);
      setSpeedSel(undefined);
      updateSet(ex.id, set.id, { speed: safeParseFloat(val) });
    }
  };

  const handleInclineChange = (val: string) => {
    if (val === '' || /^\d{0,2}([.,]\d{0,1})?$/.test(val)) {
      setLocalIncline(val);
      setInclineSel(undefined);
      updateSet(ex.id, set.id, { incline: safeParseFloat(val) });
    }
  };

  const handleOpenTimeModal = () => {
    if (isTreadmill && timerMode === 'countdown' && countdownTarget > 0) {
      setManualMinutes(String(Math.floor(countdownTarget / 60)));
      setManualSeconds(String(countdownTarget % 60));
      setModalTimerMode('countdown');
    } else {
      let curSecs = set.work_seconds ?? swElapsed;
      if (curSecs === 0 && isTreadmill && set.prev_work_seconds != null) {
        curSecs = set.prev_work_seconds;
      }
      setManualMinutes(String(Math.floor(curSecs / 60)));
      setManualSeconds(String(curSecs % 60));
      setModalTimerMode('countup');
    }
    setTimeModalVisible(true);
  };

  const handleSaveManualTime = (mins: number, secs: number, mode: 'countup' | 'countdown') => {
    const totalSecs = Math.max(0, mins * 60 + secs);
    if (isTreadmill && mode === 'countdown' && totalSecs > 0) {
      setTimerMode('countdown');
      setCountdownTarget(totalSecs);
      setCountdownRemaining(totalSecs);
      setSwRunning(false);
      setSwStartTs(null);
      setSwElapsed(0);
      updateSet(ex.id, set.id, { work_seconds: 0 });
    } else {
      setTimerMode('countup');
      setCountdownTarget(0);
      setCountdownRemaining(0);
      setSwElapsed(totalSecs);
      setSwStartTs(null);
      setSwRunning(false);
      updateSet(ex.id, set.id, { work_seconds: totalSecs });
    }
    setTimeModalVisible(false);
  };

  const handleRepsChange = (val: string) => {
    if (val === '' || /^\d{0,2}$/.test(val)) {
      setLocalReps(val);
      setRepsSel(undefined);
      updateSet(ex.id, set.id, { reps: safeParseInt(val) });
    }
  };

  const isWarmup = Boolean(warmupEnabled && !isTreadmill && !isAerobic && set.is_warmup);
  const canToggleWarmup = Boolean(warmupEnabled && !isTreadmill && !isAerobic && !set.is_completed && toggleSetWarmup);
  const displaySetLabel = getDisplaySetLabel(ex.sets, idx, Boolean(warmupEnabled && !isTreadmill && !isAerobic));

  const currentRM = calculateRM(set.weight, set.reps);
  const show1RMPercent =
    displayFields?.show1RMPercent !== false &&
    isPercent1RMEligibleExercise(ex.name, ex.muscle_group);
  const weightEntered = hasEnteredWeightForPercent(set.weight, ex.equipment);
  const stanceKey = normalizeStanceKey(set.stance, set.variation);
  const stanceMax1RM = ex.max_1rm_by_stance?.[stanceKey] ?? null;
  const weightPercent = show1RMPercent && weightEntered
    ? calculatePercentOf1RM(set.weight, stanceMax1RM, ex.equipment, bodyWeight)
    : null;
  const varKey = set.stance || set.variation || 'default';
  const prMapForVar = ex.personalRecords ? ex.personalRecords[varKey] : null;
  const isPR = !isWarmup && !!(set.weight != null && set.reps != null && set.reps > 0 && set.weight >= 0 && 
                (!prMapForVar || prMapForVar[set.reps] === undefined || set.weight > prMapForVar[set.reps]));
  
  let timeTakenStr = '';
  let restTimeStr = '';
  
  if (set.is_completed && set.completedAt) {
    if (set.rest_seconds != null && set.rest_seconds > 0) {
      const m = Math.floor(set.rest_seconds / 60);
      const s = set.rest_seconds % 60;
      restTimeStr = `☕${m > 0 ? `${m}:` : ''}${s.toString().padStart(m > 0 ? 2 : 1, '0')}${m === 0 ? 's' : ''}`;
    }
    
    let wSecs = set.work_seconds;
    if (wSecs == null) {
      if (idx === 0) {
        if (startTime) {
          const startTimeMs = new Date(startTime).getTime();
          const diff = Math.floor((set.completedAt - startTimeMs) / 1000);
          if (diff > 0) wSecs = diff;
        }
      } else {
        const prevCompletedAt = ex.sets[idx - 1]?.completedAt;
        const baseTime = prevCompletedAt || (startTime ? new Date(startTime).getTime() : null);
        if (baseTime) {
          const diff = Math.floor((set.completedAt - baseTime) / 1000);
          if (diff > 0) wSecs = diff;
        }
      }
    }
    
    if (wSecs != null && wSecs > 0) {
      const m = Math.floor(wSecs / 60);
      const s = wSecs % 60;
      const fmt = `${m > 0 ? `${m}:` : ''}${s.toString().padStart(m > 0 ? 2 : 1, '0')}${m === 0 ? 's' : ''}`;
      timeTakenStr = `⏱️${fmt}`;
    }
  }
  const hasAnyTime = !!(restTimeStr || timeTakenStr);

  const handleDeleteSet = () => {
    if (set.is_completed) {
      Alert.alert(t('ui.active_workout.alert_delete_set_error_title'), t('ui.active_workout.alert_delete_set_error_message'));
      return;
    }
    Alert.alert(
      t('ui.active_workout.alert_delete_set_title'),
      t('ui.active_workout.alert_delete_set_message', { number: set.set_number }),
      [
        { text: t('ui.common.cancel'), style: 'cancel' },
        { text: t('ui.active_workout.alert_delete_set_confirm'), style: 'destructive', onPress: () => removeSet(ex.id, set.id) }
      ]
    );
  };

  return (
    <Swipeable
      requireExternalGestureToFail={externalGesturesToFail}
      renderLeftActions={(progress, drag) => <RowDeleteActionLeft drag={drag} onPress={handleDeleteSet} />}
      renderRightActions={(progress, drag) => <RowDeleteActionRight drag={drag} onPress={handleDeleteSet} />}
      friction={2}
      leftThreshold={40}
      rightThreshold={40}
    >
      <View style={{ backgroundColor: colors.card }}>
        <View style={[styles.row, set.is_completed && styles.rowCompleted]}>
          <Pressable
            onLongPress={canToggleWarmup ? () => {
              try { Vibration.vibrate(25); } catch {}
              toggleSetWarmup?.(ex.id, set.id);
            } : undefined}
            delayLongPress={350}
            style={{
              width: isTreadmill ? 40 : (isAerobic ? 44 : 34),
              minHeight: 34,
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
              ...(isWarmup ? {
                backgroundColor: 'rgba(245, 158, 11, 0.16)',
                borderWidth: 1,
                borderColor: 'rgba(245, 158, 11, 0.45)',
                borderRadius: 6,
              } : {}),
            }}
          >
            <Text
              style={[
                styles.tdSet,
                { color: isWarmup ? '#f59e0b' : colors.text },
                isWarmup && { fontWeight: '800' },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.65}
            >
              {!isTreadmill && !isAerobic && isPR ? '🏆' : ''}{displaySetLabel}{set.side ? `(${set.side})` : ''}
            </Text>
          </Pressable>

        {isTreadmill ? (
          /* トレッドミルモード: スピード(km/h) + 角度(%) + 時間 */
          <>
            {/* Speed Column */}
            {set.is_completed ? (
              <View style={[styles.input, { width: 54, marginHorizontal: 2 }, styles.inputReadOnly]}>
                <Text style={[styles.inputReadOnlyText, { color: colors.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                  {localSpeed ? `${localSpeed}` : (set.speed != null ? `${set.speed}` : (set.prev_speed != null ? `${set.prev_speed}` : '-'))}
                </Text>
              </View>
            ) : (
              <CompactSwipeableInput 
                inputRef={speedInputRef}
                panGestureRef={speedPanRef}
                style={[styles.input, { width: 54, marginHorizontal: 2, color: colors.text }]} 
                keyboardType="decimal-pad" 
                step={0.1}
                placeholder={set.prev_speed != null ? String(set.prev_speed) : "-"} 
                placeholderTextColor="rgba(255,255,255,0.2)"
                value={localSpeed}
                selection={localSpeed === '' ? (speedSel ?? { start: 0, end: 0 }) : speedSel}
                onSelectionChange={() => {}}
                onChangeText={handleSpeedChange}
                selectTextOnFocus={true}
                onFocus={() => {
                  setActiveSetForCalc({ exId: ex.id, setId: set.id });
                  originalSpeedRef.current = localSpeed;
                  if (localSpeed === '') setSpeedSel({ start: 0, end: 0 });
                }}
                onBlur={() => {
                  setSpeedSel(undefined);
                  const trimmed = localSpeed.trim();
                  if (trimmed === '' || trimmed === '.' || trimmed === ',') {
                    const restored = originalSpeedRef.current;
                    setLocalSpeed(restored);
                    updateSet(ex.id, set.id, { speed: safeParseFloat(restored) });
                  }
                }}
                returnKeyType="next"
                onSubmitEditing={() => inclineInputRef.current?.focus()}
              />
            )}

            {/* Incline Column */}
            {set.is_completed ? (
              <View style={[styles.input, { width: 48, marginHorizontal: 2 }, styles.inputReadOnly]}>
                <Text style={[styles.inputReadOnlyText, { color: colors.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                  {localIncline ? `${localIncline}%` : (set.incline != null ? `${set.incline}%` : (set.prev_incline != null ? `${set.prev_incline}%` : '-'))}
                </Text>
              </View>
            ) : (
              <CompactSwipeableInput 
                inputRef={inclineInputRef}
                panGestureRef={inclinePanRef}
                style={[styles.input, { width: 48, marginHorizontal: 2, color: colors.text }]} 
                keyboardType="decimal-pad" 
                step={1}
                placeholder={set.prev_incline != null ? `${set.prev_incline}%` : "-"} 
                placeholderTextColor="rgba(255,255,255,0.2)"
                value={localIncline}
                selection={localIncline === '' ? (inclineSel ?? { start: 0, end: 0 }) : inclineSel}
                onSelectionChange={() => {}}
                onChangeText={handleInclineChange}
                selectTextOnFocus={true}
                onFocus={() => {
                  originalInclineRef.current = localIncline;
                  if (localIncline === '') setInclineSel({ start: 0, end: 0 });
                }}
                onBlur={() => {
                  setInclineSel(undefined);
                  const trimmed = localIncline.trim();
                  if (trimmed === '' || trimmed === '.' || trimmed === ',') {
                    const restored = originalInclineRef.current;
                    setLocalIncline(restored);
                    updateSet(ex.id, set.id, { incline: safeParseFloat(restored) });
                  }
                }}
                returnKeyType="done"
                onSubmitEditing={() => Keyboard.dismiss()}
              />
            )}

            {/* Time / Stopwatch Column */}
            <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 }}>
              {set.is_completed ? (
                <Text style={{ color: colors.success, fontSize: 16, fontWeight: 'bold', letterSpacing: 1 }}>
                  {formatTimerDisplay(set.work_seconds ?? swElapsed)}
                </Text>
              ) : (
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
                  <GHTouchableOpacity
                    disallowInterruption={true}
                    activeOpacity={0.7}
                    onPress={handleOpenTimeModal}
                    style={styles.timeInputBtn}
                  >
                    {timerMode === 'countdown' ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
                        <Ionicons pointerEvents="none" name="hourglass-outline" size={12} color={colors.primary} style={{ marginRight: 2 }} />
                        <Text
                          pointerEvents="none"
                          numberOfLines={1}
                          style={{ color: colors.primary, fontSize: 13, fontWeight: 'bold', letterSpacing: 0.3 }}
                        >
                          {formatTimerDisplay(countdownRemaining)}
                        </Text>
                      </View>
                    ) : (
                      <Text
                        pointerEvents="none"
                        numberOfLines={1}
                        style={{
                          color: (!swRunning && swElapsed === 0 && set.work_seconds == null && set.prev_work_seconds != null)
                            ? 'rgba(255,255,255,0.4)'
                            : colors.primary,
                          fontSize: 14,
                          fontWeight: 'bold',
                          letterSpacing: 0.5,
                        }}
                      >
                        {(!swRunning && swElapsed === 0 && set.work_seconds == null && set.prev_work_seconds != null)
                          ? formatTimerDisplay(set.prev_work_seconds)
                          : formatTimerDisplay(swElapsed)}
                      </Text>
                    )}
                  </GHTouchableOpacity>
                  <GHTouchableOpacity
                    disallowInterruption={true}
                    activeOpacity={0.7}
                    style={{
                      backgroundColor: swRunning ? colors.danger : colors.success,
                      width: 28,
                      height: 28,
                      borderRadius: 14,
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginLeft: 4,
                    }}
                    onPress={() => {
                      if (!swRunning) {
                        if (timerMode === 'countdown') {
                          if (countdownRemaining <= 0) {
                            setCountdownRemaining(countdownTarget);
                            setSwStartTs(Date.now());
                            setSwRunning(true);
                          } else {
                            const alreadyElapsed = calculateActualWorkSeconds(countdownTarget, countdownRemaining);
                            setSwStartTs(Date.now() - alreadyElapsed * 1000);
                            setSwRunning(true);
                          }
                        } else {
                          const now = Date.now() - swElapsed * 1000;
                          setSwStartTs(now);
                          setSwRunning(true);
                        }
                      } else {
                        setSwRunning(false);
                        if (timerMode === 'countdown') {
                          const actual = calculateActualWorkSeconds(countdownTarget, countdownRemaining);
                          setSwElapsed(actual);
                          updateSet(ex.id, set.id, { work_seconds: actual });
                        } else {
                          updateSet(ex.id, set.id, { work_seconds: swElapsed });
                        }
                      }
                    }}
                  >
                    <Ionicons pointerEvents="none" name={swRunning ? 'pause' : 'play'} size={14} color="#fff" style={{ marginLeft: swRunning ? 0 : 2 }} />
                  </GHTouchableOpacity>
                  {((timerMode === 'countdown' && (countdownRemaining !== countdownTarget || (swElapsed > 0 && !swRunning))) ||
                    (timerMode === 'countup' && swElapsed > 0 && !swRunning)) && (
                    <GHTouchableOpacity
                      disallowInterruption={true}
                      activeOpacity={0.7}
                      hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                      style={{ width: 22, height: 28, alignItems: 'center', justifyContent: 'center', marginLeft: 3 }}
                      onPress={() => {
                        if (timerMode === 'countdown') {
                          if (countdownRemaining !== countdownTarget) {
                            setCountdownRemaining(countdownTarget);
                            setSwStartTs(null);
                            setSwRunning(false);
                            setSwElapsed(0);
                            updateSet(ex.id, set.id, { work_seconds: null });
                          } else {
                            setTimerMode('countup');
                            setCountdownTarget(0);
                            setCountdownRemaining(0);
                            setSwElapsed(0);
                            setSwStartTs(null);
                            updateSet(ex.id, set.id, { work_seconds: null });
                          }
                        } else {
                          setSwElapsed(0);
                          setSwStartTs(null);
                          updateSet(ex.id, set.id, { work_seconds: null });
                        }
                      }}
                    >
                      <Ionicons pointerEvents="none" name="refresh" size={15} color={colors.textMuted} />
                    </GHTouchableOpacity>
                  )}
                </View>
              )}
            </View>
          </>
        ) : isAerobic ? (
          /* 有酸素モード: ストップウォッチ表示 */
          set.is_completed ? (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 }}>
              <Text style={{ color: colors.success, fontSize: 22, fontWeight: 'bold', letterSpacing: 2 }}>
                {formatAerobicTime(set.work_seconds ?? swElapsed)}
              </Text>
            </View>
          ) : (
            <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 }}>
              <Text style={{ color: colors.primary, fontSize: 22, fontWeight: 'bold', letterSpacing: 2, minWidth: 60, textAlign: 'center' }}>
                {formatAerobicTime(swElapsed)}
              </Text>
              <GHTouchableOpacity
                disallowInterruption={true}
                activeOpacity={0.7}
                style={{ backgroundColor: swRunning ? colors.danger : colors.success, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 }}
                onPress={() => {
                  if (!swRunning) {
                    const now = Date.now() - swElapsed * 1000;
                    setSwStartTs(now);
                    setSwRunning(true);
                  } else {
                    setSwRunning(false);
                    updateSet(ex.id, set.id, { work_seconds: swElapsed });
                  }
                }}
              >
                <Text pointerEvents="none" style={{ color: '#fff', fontWeight: 'bold', fontSize: 14 }}>
                  {swRunning ? t('ui.active_workout.aerobic_stop') : (swElapsed > 0 ? t('ui.active_workout.aerobic_resume') : t('ui.active_workout.aerobic_start'))}
                </Text>
              </GHTouchableOpacity>
              {swElapsed > 0 && !swRunning && (
                <GHTouchableOpacity
                  disallowInterruption={true}
                  activeOpacity={0.7}
                  hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                  onPress={() => { setSwElapsed(0); setSwStartTs(null); updateSet(ex.id, set.id, { work_seconds: null }); }}
                >
                  <Ionicons pointerEvents="none" name="refresh" size={18} color={colors.textMuted} />
                </GHTouchableOpacity>
              )}
            </View>
          )
        ) : (
          <>
            {/* Weight Column */}
            {ex.name === 'プランク' ? (
              <View style={[styles.input, styles.inputReadOnly, { backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border }]}>
                <Text style={[styles.inputReadOnlyText, { color: colors.textMuted }]}>{t('equipment.自重')}</Text>
              </View>
            ) : set.is_completed ? (
              <View style={[styles.input, styles.inputReadOnly]}>
                <Text style={[styles.inputReadOnlyText, { color: colors.text }]}>{localWeight || (set.prev_weight ? String(set.prev_weight) : '-')}</Text>
              </View>
            ) : (
              <CompactSwipeableInput 
                panGestureRef={weightPanRef}
                style={[styles.input, { color: colors.text }]} 
                keyboardType="decimal-pad" 
                step={ex.weight_step ?? 2.5}
                placeholder={set.prev_weight ? String(set.prev_weight) : "-"} 
                placeholderTextColor="rgba(255,255,255,0.2)"
                value={localWeight}
                selection={localWeight === '' ? (weightSel ?? { start: 0, end: 0 }) : weightSel}
                onSelectionChange={() => {}}
                onChangeText={handleWeightChange}
                selectTextOnFocus={true}
                onFocus={() => {
                  setActiveSetForCalc({ exId: ex.id, setId: set.id });
                  originalWeightRef.current = localWeight;
                  if (localWeight === '') setWeightSel({ start: 0, end: 0 });
                }}
                onBlur={() => {
                  setWeightSel(undefined);
                  const trimmed = localWeight.trim();
                  if (trimmed === '' || trimmed === '.' || trimmed === ',') {
                    const restored = originalWeightRef.current;
                    setLocalWeight(restored);
                    updateSet(ex.id, set.id, { weight: safeParseFloat(restored) });
                  }
                }}
                returnKeyType="next"
                onSubmitEditing={() => repsInputRef.current?.focus()}
              />
            )}

            {/* Reps Column */}
            {ex.name === 'プランク' ? (
              set.is_completed ? (
                <View style={[styles.input, { width: 36, marginHorizontal: 2 }, styles.inputReadOnly]}>
                  <Text style={[styles.inputReadOnlyText, { color: colors.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                    {localReps ? `${localReps}${t('ui.active_workout.seconds_unit')}` : (set.prev_reps ? `${set.prev_reps}${t('ui.active_workout.seconds_unit')}` : '-')}
                  </Text>
                </View>
              ) : (
                <CompactSwipeableInput 
                  inputRef={repsInputRef}
                  panGestureRef={repsPanRef}
                  style={[styles.input, { width: 36, marginHorizontal: 2, color: colors.text }]} 
                  keyboardType="numeric" 
                  step={1}
                  placeholder={set.prev_reps ? `${set.prev_reps}${t('ui.active_workout.seconds_unit')}` : t('ui.active_workout.seconds_unit')} 
                  placeholderTextColor="rgba(255,255,255,0.2)"
                  value={localReps}
                  selection={localReps === '' ? (repsSel ?? { start: 0, end: 0 }) : repsSel}
                  onSelectionChange={() => {}}
                  onChangeText={handleRepsChange}
                  selectTextOnFocus={true}
                  onFocus={() => {
                    originalRepsRef.current = localReps;
                    if (localReps === '') setRepsSel({ start: 0, end: 0 });
                  }}
                  onBlur={() => {
                    setRepsSel(undefined);
                    const trimmed = localReps.trim();
                    if (trimmed === '') {
                      const restored = originalRepsRef.current;
                      setLocalReps(restored);
                      updateSet(ex.id, set.id, { reps: safeParseInt(restored) });
                    }
                  }}
                  returnKeyType="done"
                  onSubmitEditing={() => Keyboard.dismiss()}
                />
              )
            ) : set.is_completed ? (
              <View style={[styles.input, { width: 36, marginHorizontal: 2 }, styles.inputReadOnly]}>
                <Text style={[styles.inputReadOnlyText, { color: colors.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                  {localReps || (set.prev_reps ? String(set.prev_reps) : '-')}
                </Text>
              </View>
            ) : (
              <CompactSwipeableInput 
                inputRef={repsInputRef}
                panGestureRef={repsPanRef}
                style={[styles.input, { width: 36, marginHorizontal: 2, color: colors.text }]} 
                keyboardType="numeric" 
                step={1}
                placeholder={set.prev_reps ? String(set.prev_reps) : "-"} 
                placeholderTextColor="rgba(255,255,255,0.2)"
                value={localReps}
                selection={localReps === '' ? (repsSel ?? { start: 0, end: 0 }) : repsSel}
                onSelectionChange={() => {}}
                onChangeText={handleRepsChange}
                selectTextOnFocus={true}
                onFocus={() => {
                  originalRepsRef.current = localReps;
                  if (localReps === '') setRepsSel({ start: 0, end: 0 });
                }}
                onBlur={() => {
                  setRepsSel(undefined);
                  const trimmed = localReps.trim();
                  if (trimmed === '') {
                    const restored = originalRepsRef.current;
                    setLocalReps(restored);
                    updateSet(ex.id, set.id, { reps: safeParseInt(restored) });
                  }
                }}
                returnKeyType={displayFields?.showRpe !== false ? "next" : "done"}
                onSubmitEditing={() => {
                  if (displayFields?.showRpe !== false) {
                    rpeInputRef.current?.focus();
                  } else {
                    Keyboard.dismiss();
                  }
                }}
              />
            )}

            {/* RPE Column */}
            {displayFields?.showRpe !== false ? (
              ex.name === 'プランク' ? (
                set.is_completed ? (
                  <View style={[styles.input, { width: 32, marginHorizontal: 2 }, styles.inputReadOnly]}>
                    <Ionicons name="timer-outline" size={18} color={colors.textMuted} />
                  </View>
                ) : (
                  <TimerButton 
                    onTimeCapture={(seconds: number) => {
                      setLocalReps(String(seconds));
                      updateSet(ex.id, set.id, { reps: seconds });
                    }}
                  />
                )
              ) : set.is_completed ? (
                <View style={[styles.input, { width: 32, marginHorizontal: 2 }, styles.inputReadOnly]}>
                  <Text style={[styles.inputReadOnlyText, { color: colors.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                    {localRpe || '-'}
                  </Text>
                </View>
              ) : (
                <CompactSwipeableInput 
                  inputRef={rpeInputRef}
                  panGestureRef={rpePanRef}
                  style={[styles.input, { width: 32, marginHorizontal: 2, color: colors.text }]} 
                  keyboardType="numeric" 
                  step={0.5}
                  maxValue={10}
                  allowedValues={RPE_ALLOWED_VALUES}
                  placeholder="-" 
                  placeholderTextColor="rgba(255,255,255,0.2)"
                  value={localRpe}
                  selection={localRpe === '' ? (rpeSel ?? { start: 0, end: 0 }) : rpeSel}
                  onSelectionChange={() => {}}
                  onChangeText={(val) => {
                    if (val === '' || /^\d{0,2}([.,]\d{0,1})?$/.test(val)) {
                      const num = safeParseFloat(val);
                      if (num !== null && num > 10) {
                        setLocalRpe('10');
                        setRpeSel(undefined);
                        updateSet(ex.id, set.id, { rpe: 10 });
                      } else {
                        setLocalRpe(val);
                        setRpeSel(undefined);
                        updateSet(ex.id, set.id, { rpe: num });
                      }
                    }
                  }}
                  selectTextOnFocus={true}
                  onFocus={() => {
                    originalRpeRef.current = localRpe;
                    if (localRpe === '') setRpeSel({ start: 0, end: 0 });
                  }}
                  onBlur={() => {
                    setRpeSel(undefined);
                    const trimmed = localRpe.trim();
                    if (trimmed === '' || trimmed === '.' || trimmed === ',') {
                      const restored = originalRpeRef.current;
                      setLocalRpe(restored);
                      updateSet(ex.id, set.id, { rpe: safeParseFloat(restored) });
                    }
                  }}
                  returnKeyType="done"
                  onSubmitEditing={() => Keyboard.dismiss()}
                />
              )
            ) : null}

            {/* Stance & 1RM / Timer Column (案B: マイクロ2段スタック) */}
            {(displayFields?.showStance !== false || displayFields?.show1RM !== false || displayFields?.show1RMPercent !== false) && (
              <View style={styles.metaStackCell}>
                {/* 上段: スタンス ＋ 休憩時間 */}
                {(displayFields?.showStance !== false || !!restTimeStr) && (
                  <View style={styles.metaRow}>
                    <View style={styles.metaLeftCol}>
                      {displayFields?.showStance !== false ? (
                        set.is_completed ? (
                          <Text
                            style={[
                              styles.stackStanceText,
                              { color: (set.stance || set.variation) ? colors.primary : colors.textMuted }
                            ]}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                            minimumFontScale={0.75}
                          >
                            {(set.stance || set.variation)
                              ? translateStance(set.stance || set.variation)
                              : '-'}
                          </Text>
                        ) : (
                          <GHTouchableOpacity
                            style={{ maxWidth: '100%' }}
                            onPress={() => {
                              const curStance = set.stance || set.variation || null;
                              setStanceModalTarget({ type: 'set', exId: ex.id, setId: set.id, currentValue: curStance });
                              setStanceModalVisible(true);
                            }}
                            hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                          >
                            <Text
                              style={[
                                styles.stackStanceText,
                                {
                                  color: (set.stance || set.variation) ? colors.primary : colors.textMuted,
                                  textDecorationLine: (set.stance || set.variation) ? 'none' : 'underline'
                                }
                              ]}
                              numberOfLines={1}
                              adjustsFontSizeToFit
                              minimumFontScale={0.75}
                            >
                              {(set.stance || set.variation)
                                ? translateStance(set.stance || set.variation)
                                : t('ui.active_workout.stance_add_link')}
                            </Text>
                          </GHTouchableOpacity>
                        )
                      ) : null}
                    </View>
                    {hasAnyTime && (
                      <View style={styles.metaTimeCol}>
                        {restTimeStr ? (
                          <Text
                            style={[styles.stackTimeText, { color: colors.textMuted }]}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                            minimumFontScale={0.7}
                          >
                            {restTimeStr}
                          </Text>
                        ) : null}
                      </View>
                    )}
                  </View>
                )}

                {/* 下段: %1RM：1RM重量 ＋ セットタイム */}
                {((show1RMPercent && weightEntered) || (displayFields?.show1RM !== false && currentRM != null) || !!timeTakenStr) && (
                  <View style={styles.metaRow}>
                    <View style={styles.metaLeftCol}>
                      {((show1RMPercent && weightEntered) || (displayFields?.show1RM !== false && currentRM != null)) && (
                        <Text
                          style={[styles.stackRmCombinedText, { color: colors.textMuted }]}
                          numberOfLines={1}
                          adjustsFontSizeToFit
                          minimumFontScale={0.7}
                        >
                          {show1RMPercent && weightEntered && (
                            <Text
                              style={[
                                styles.stackPercentText,
                                { color: weightPercent !== null ? colors.primary : colors.textMuted },
                              ]}
                            >
                              {weightPercent !== null ? `${weightPercent}%` : '-%'}
                            </Text>
                          )}
                          {show1RMPercent && weightEntered && displayFields?.show1RM !== false && currentRM != null && (
                            <Text style={{ color: colors.textMuted }}>:</Text>
                          )}
                          {displayFields?.show1RM !== false && currentRM != null && (
                            <Text style={styles.stackRmText}>
                              {ex.equipment === '自重' ? `BW+${currentRM}${weightUnit}` : `${currentRM}${weightUnit}`}
                            </Text>
                          )}
                        </Text>
                      )}
                    </View>
                    {hasAnyTime && (
                      <View style={styles.metaTimeCol}>
                        {timeTakenStr ? (
                          <Text
                            style={[styles.stackTimeText, { color: colors.success }]}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                            minimumFontScale={0.7}
                          >
                            {timeTakenStr}
                          </Text>
                        ) : null}
                      </View>
                    )}
                  </View>
                )}
              </View>
            )}
          </>
        )}

        {/* Check Button & RM Display */}
        <View style={{ width: 30, alignItems: 'center' }}>
          <GHTouchableOpacity
            style={[
              styles.checkBtn,
              set.is_completed && { backgroundColor: colors.success },
            ]}
            hitSlop={{ top: 8, bottom: 8, left: 6, right: 8 }}
            onPress={() => {
              Keyboard.dismiss();
              if ((isAerobic || isTreadmill) && !set.is_completed) {
                let finalSeconds = swElapsed;
                if (isTreadmill && timerMode === 'countdown') {
                  if (swRunning) {
                    setSwRunning(false);
                    const currentElapsed = Math.floor((Date.now() - (swStartTs ?? Date.now())) / 1000);
                    const rem = calculateRemainingSeconds(countdownTarget, currentElapsed);
                    setCountdownRemaining(rem);
                    finalSeconds = calculateActualWorkSeconds(countdownTarget, rem);
                  } else {
                    finalSeconds = calculateActualWorkSeconds(countdownTarget, countdownRemaining);
                  }
                  setSwElapsed(finalSeconds);
                } else {
                  if (swRunning) {
                    setSwRunning(false);
                    finalSeconds = Math.floor((Date.now() - (swStartTs ?? Date.now())) / 1000);
                    setSwElapsed(finalSeconds);
                  } else if (isTreadmill && (finalSeconds === 0 || set.work_seconds == null) && set.prev_work_seconds != null) {
                    finalSeconds = set.prev_work_seconds;
                    setSwElapsed(finalSeconds);
                  }
                }
                const updates: any = { work_seconds: finalSeconds };
                if (isTreadmill) {
                  const spd = safeParseFloat(localSpeed);
                  const inc = safeParseFloat(localIncline);
                  if (spd !== null) {
                    updates.speed = spd;
                  } else if (set.prev_speed != null) {
                    updates.speed = set.prev_speed;
                    setLocalSpeed(String(set.prev_speed));
                  }
                  if (inc !== null) {
                    updates.incline = inc;
                  } else if (set.prev_incline != null) {
                    updates.incline = set.prev_incline;
                    setLocalIncline(String(set.prev_incline));
                  }
                }
                updateSet(ex.id, set.id, updates);
              }
              toggleSetComplete(ex.id, set.id);
            }}
          >
            <Ionicons name="checkmark" size={16} color={set.is_completed ? '#fff' : colors.textMuted} />
          </GHTouchableOpacity>
        </View>
      </View>

      {/* 手動時間入力モーダル */}
      <Modal visible={timeModalVisible} transparent animationType="fade" onRequestClose={() => setTimeModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>{t('ui.active_workout.manual_time_prompt') || '走行時間の手動設定'}</Text>
            
            {/* モード切替タブ（トレッドミルのみ） */}
            {isTreadmill && (
              <View style={[styles.timerModeTabContainer, { backgroundColor: colors.background, borderColor: colors.border }]}>
                <TouchableOpacity
                  style={[styles.timerModeTab, modalTimerMode === 'countup' && { backgroundColor: colors.primary }]}
                  onPress={() => setModalTimerMode('countup')}
                >
                  <Text style={[styles.timerModeTabText, { color: colors.textMuted }, modalTimerMode === 'countup' && styles.timerModeTabTextActive]}>
                    {t('ui.active_workout.timer_mode_countup') || '⏱️ カウントアップ'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.timerModeTab, modalTimerMode === 'countdown' && { backgroundColor: colors.primary }]}
                  onPress={() => setModalTimerMode('countdown')}
                >
                  <Text style={[styles.timerModeTabText, { color: colors.textMuted }, modalTimerMode === 'countdown' && styles.timerModeTabTextActive]}>
                    {t('ui.active_workout.timer_mode_countdown') || '⏳ カウントダウン'}
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginVertical: 16 }}>
              <TextInput
                style={[styles.timeModalInput, { backgroundColor: colors.background, color: colors.text, borderColor: colors.border }]}
                keyboardType="numeric"
                value={manualMinutes}
                onChangeText={setManualMinutes}
                placeholder="0"
                placeholderTextColor="rgba(255,255,255,0.3)"
                autoFocus
              />
              <Text style={{ color: colors.text, fontSize: 16, marginHorizontal: 6 }}>{t('ui.active_workout.minutes_unit') || '分'}</Text>
              <TextInput
                style={[styles.timeModalInput, { backgroundColor: colors.background, color: colors.text, borderColor: colors.border }]}
                keyboardType="numeric"
                value={manualSeconds}
                onChangeText={setManualSeconds}
                placeholder="00"
                placeholderTextColor="rgba(255,255,255,0.3)"
              />
              <Text style={{ color: colors.text, fontSize: 16, marginLeft: 6 }}>{t('ui.active_workout.seconds_unit') || '秒'}</Text>
            </View>

            {/* クイック分選択ボタン */}
            <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 20, flexWrap: 'wrap' }}>
              {[5, 10, 15, 20, 30].map(m => (
                <TouchableOpacity
                  key={m}
                  style={[styles.quickTimeBtn, { backgroundColor: colors.background, borderColor: colors.border }]}
                  onPress={() => {
                    setManualMinutes(String(m));
                    setManualSeconds('0');
                    if (isTreadmill) {
                      setModalTimerMode('countdown');
                    }
                  }}
                >
                  <Text style={[styles.quickTimeBtnText, { color: colors.primary }]}>{m}分</Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 12 }}>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: colors.background, borderColor: colors.border, borderWidth: 1 }]}
                onPress={() => setTimeModalVisible(false)}
              >
                <Text style={{ color: colors.text, fontWeight: '600' }}>{t('ui.common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: colors.primary }]}
                onPress={() => {
                  const m = parseInt(manualMinutes, 10) || 0;
                  const s = parseInt(manualSeconds, 10) || 0;
                  handleSaveManualTime(m, s, modalTimerMode);
                }}
              >
                <Text style={{ color: '#ffffff', fontWeight: 'bold' }}>{t('ui.common.confirm') || '確定'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
    </Swipeable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', marginBottom: 6, paddingHorizontal: 4 },
  rowCompleted: { opacity: 0.7 },
  tdSet: { width: '100%', textAlign: 'center', fontSize: 14, fontWeight: '500' },
  input: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    width: 60,
    height: 30,
    marginHorizontal: 2,
    borderRadius: 6,
    paddingVertical: 0,
    paddingTop: 0,
    paddingBottom: 0,
    paddingHorizontal: 2,
    textAlign: 'center',
    textAlignVertical: 'center',
    includeFontPadding: false,
    fontSize: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  inputReadOnly: { opacity: 0.7, justifyContent: 'center', alignItems: 'center' },
  inputReadOnlyText: { fontSize: 15, textAlign: 'center', textAlignVertical: 'center', includeFontPadding: false },
  timeInputBtn: {
    width: 68,
    height: 30,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 6,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 2,
  },
  checkBtn: { width: 28, height: 28, backgroundColor: 'rgba(255, 255, 255, 0.1)', borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  deleteAction: {
    backgroundColor: '#ff4444',
    justifyContent: 'center',
    alignItems: 'center',
    width: 80,
    height: '100%',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    borderRadius: 16,
    padding: 20,
    width: '100%',
    maxWidth: 340,
    borderWidth: 1,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  timeModalInput: {
    fontSize: 22,
    fontWeight: 'bold',
    width: 68,
    height: 44,
    borderRadius: 8,
    borderWidth: 1,
    textAlign: 'center',
  },
  quickTimeBtn: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  quickTimeBtnText: {
    fontSize: 13,
    fontWeight: '600',
  },
  modalBtn: {
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
  },
  timerModeTabContainer: {
    flexDirection: 'row',
    borderRadius: 8,
    borderWidth: 1,
    padding: 4,
    marginTop: 12,
    marginBottom: 8,
  },
  timerModeTab: {
    flex: 1,
    minHeight: 36,
    justifyContent: 'center',
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 6,
  },
  timerModeTabText: {
    fontSize: 13,
    fontWeight: '600',
  },
  timerModeTabTextActive: {
    color: '#ffffff',
    fontWeight: 'bold',
  },
  metaStackCell: {
    flex: 1,
    minWidth: 0,
    overflow: 'hidden',
    height: 32,
    justifyContent: 'center',
    paddingLeft: 4,
    paddingRight: 2,
  },
  metaRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
  },
  metaLeftCol: {
    flex: 1,
    minWidth: 0,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  metaTimeCol: {
    width: 42,
    paddingLeft: 2,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  stackStanceText: {
    fontSize: 10,
    fontWeight: '500',
    lineHeight: 13,
    maxWidth: '100%',
  },
  stackRmCombinedText: {
    fontSize: 10,
    fontWeight: '700',
    lineHeight: 14,
    maxWidth: '100%',
  },
  stackPercentText: {
    fontSize: 10,
    fontWeight: '700',
    lineHeight: 14,
  },
  stackRmText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#f5a623',
    lineHeight: 14,
    maxWidth: '100%',
  },
  stackTimeText: {
    width: '100%',
    textAlign: 'left',
    fontSize: 9.5,
    lineHeight: 13,
  },
});
