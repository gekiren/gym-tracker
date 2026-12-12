import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  TextInput,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../../src/theme';
import { useTranslation } from 'react-i18next';
import {
  calculateSupersetPlates,
  getAvailablePlates,
  getBarPresets,
  getPlateVisualSpec,
  groupPlatesSummary,
  type PlateCountGroup,
  type SupersetWeightPlan,
} from '../../src/utils/plateCalculatorUtils';
import {
  createDefaultPlateCalculatorState,
  getCachedPlateCalculatorState,
  loadPlateCalculatorStateFromDB,
  savePlateCalculatorStateToDB,
  setCachedPlateCalculatorState,
  type PlateCalcMode,
  type PlateCalculatorPersistedState,
} from '../../src/utils/plateCalculatorStorage';

interface PlateCalculatorModalProps {
  visible: boolean;
  onClose: () => void;
  weightUnit: 'kg' | 'lbs' | string;
  onApply: (totalWeight: number) => void;
}

const DECIMAL_INPUT_REGEX = /^\d{0,3}(\.\d{0,2})?$/;
const DB_SAVE_DEBOUNCE_MS = 300;

export const PlateCalculatorModal: React.FC<PlateCalculatorModalProps> = ({
  visible,
  onClose,
  weightUnit,
  onApply,
}) => {
  const { t } = useTranslation();
  const { colors } = useAppTheme();

  const initialStateRef = useRef<PlateCalculatorPersistedState | null>(null);
  if (!initialStateRef.current) {
    initialStateRef.current = getCachedPlateCalculatorState(weightUnit);
  }

  const [mode, setMode] = useState<PlateCalcMode>(initialStateRef.current.mode);
  const [plateCalcBar, setPlateCalcBar] = useState(initialStateRef.current.plateCalcBar);
  const [platesOnOneSide, setPlatesOnOneSide] = useState<number[]>(
    initialStateRef.current.platesOnOneSide
  );
  const [isCustomBar, setIsCustomBar] = useState(initialStateRef.current.isCustomBar);
  const [customBarText, setCustomBarText] = useState(initialStateRef.current.customBarText);

  // Superset Mode State
  const [weight1Text, setWeight1Text] = useState(initialStateRef.current.weight1Text);
  const [weight2Text, setWeight2Text] = useState(initialStateRef.current.weight2Text);

  const hasUserInteractedRef = useRef(false);
  const prevWeightUnitRef = useRef(weightUnit);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const applyPersistedState = useCallback((next: PlateCalculatorPersistedState) => {
    setMode(next.mode);
    setPlateCalcBar(next.plateCalcBar);
    setIsCustomBar(next.isCustomBar);
    setCustomBarText(next.customBarText);
    setPlatesOnOneSide(next.platesOnOneSide);
    setWeight1Text(next.weight1Text);
    setWeight2Text(next.weight2Text);
  }, []);

  // 初回マウント時にSQLiteから最後の計算状態を復元（復元前のユーザー編集は上書きしない）
  useEffect(() => {
    let cancelled = false;
    loadPlateCalculatorStateFromDB(weightUnit).then((loaded) => {
      if (!cancelled && loaded && !hasUserInteractedRef.current) {
        applyPersistedState(loaded);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [applyPersistedState, weightUnit]);

  // 単位設定（kg ⇄ lbs）が変更された場合のみ新しい単位に合わせてリセット
  useEffect(() => {
    if (prevWeightUnitRef.current !== weightUnit) {
      prevWeightUnitRef.current = weightUnit;
      const converted = createDefaultPlateCalculatorState(weightUnit, mode);
      hasUserInteractedRef.current = true;
      applyPersistedState(converted);
    }
  }, [weightUnit, mode, applyPersistedState]);

  const currentPersistedState: PlateCalculatorPersistedState = useMemo(
    () => ({
      mode,
      weightUnit,
      plateCalcBar,
      isCustomBar,
      customBarText,
      platesOnOneSide,
      weight1Text,
      weight2Text,
    }),
    [mode, weightUnit, plateCalcBar, isCustomBar, customBarText, platesOnOneSide, weight1Text, weight2Text]
  );

  const latestStateRef = useRef(currentPersistedState);
  latestStateRef.current = currentPersistedState;

  // ユーザー操作後はメモリキャッシュを即時更新し、DBへデバウンス保存
  useEffect(() => {
    if (!hasUserInteractedRef.current) return;
    setCachedPlateCalculatorState(currentPersistedState);
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null;
      void savePlateCalculatorStateToDB(currentPersistedState);
    }, DB_SAVE_DEBOUNCE_MS);
  }, [currentPersistedState]);

  // アンマウント時に未保存のデバウンスをフラッシュ
  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
        void savePlateCalculatorStateToDB(latestStateRef.current);
      }
    };
  }, []);

  const flushPersist = useCallback(() => {
    if (!hasUserInteractedRef.current) return;
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    setCachedPlateCalculatorState(latestStateRef.current);
    void savePlateCalculatorStateToDB(latestStateRef.current);
  }, []);

  const markInteracted = () => {
    hasUserInteractedRef.current = true;
  };

  const handleClose = () => {
    flushPersist();
    onClose();
  };

  const barPresets = getBarPresets(weightUnit);
  const availablePlates = getAvailablePlates(weightUnit);

  const totalPlateWeight = plateCalcBar + platesOnOneSide.reduce((a, b) => a + b, 0) * 2;

  const handleApplyWeight = (weight: number) => {
    flushPersist();
    onApply(weight);
    onClose();
  };

  const parsedWeight1 = parseFloat(weight1Text);
  const parsedWeight2 = parseFloat(weight2Text);
  const hasValidSupersetInputs =
    weight1Text.trim() !== '' &&
    weight2Text.trim() !== '' &&
    Number.isFinite(parsedWeight1) &&
    Number.isFinite(parsedWeight2) &&
    parsedWeight1 >= 0 &&
    parsedWeight2 >= 0;

  const supersetResult = useMemo(() => {
    if (!hasValidSupersetInputs) return null;
    return calculateSupersetPlates(parsedWeight1, parsedWeight2, plateCalcBar, weightUnit);
  }, [hasValidSupersetInputs, parsedWeight1, parsedWeight2, plateCalcBar, weightUnit]);

  const formatPlateGroups = (groups: PlateCountGroup[]) =>
    groups.map((g) => `${g.weight}${weightUnit} × ${g.count}`).join('  +  ');

  const renderPlateChips = (groups: PlateCountGroup[], highlight: boolean) => {
    if (groups.length === 0) {
      return (
        <Text style={[styles.emptyPlateText, { color: colors.textMuted }]}>
          {t('ui.active_workout.plate_calc_superset_none')}
        </Text>
      );
    }
    return (
      <View style={styles.plateChipRow}>
        {groups.map((g) => (
          <View
            key={g.weight}
            style={[
              styles.plateChip,
              {
                backgroundColor: highlight ? 'rgba(79, 172, 254, 0.16)' : colors.card,
                borderColor: highlight ? colors.primary : colors.border,
              },
            ]}
          >
            <Text style={[styles.plateChipText, { color: highlight ? colors.primary : colors.text }]}>
              {g.weight}
              {weightUnit} × {g.count}
            </Text>
          </View>
        ))}
      </View>
    );
  };

  const renderSupersetBarCard = (label: string, plan: SupersetWeightPlan, commonPlates: number[]) => {
    const commonGroups = groupPlatesSummary(commonPlates);
    const extraGroups = groupPlatesSummary(plan.extraPlates);

    return (
      <View
        style={[
          styles.supersetWeightCard,
          { backgroundColor: colors.background, borderColor: colors.border },
        ]}
      >
        <View style={styles.supersetWeightHeader}>
          <View style={styles.supersetWeightTitleRow}>
            <Text style={[styles.supersetWeightLabel, { color: colors.textMuted }]}>{label}</Text>
            <Text style={[styles.supersetWeightValue, { color: colors.text }]}>
              {plan.actualWeight} {weightUnit}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => handleApplyWeight(plan.actualWeight)}
            style={[styles.miniApplyBtn, { borderColor: colors.primary }]}
            hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          >
            <Text style={[styles.miniApplyBtnText, { color: colors.primary }]}>
              {t('ui.active_workout.plate_calc_superset_apply_short')}
            </Text>
          </TouchableOpacity>
        </View>

        {!plan.isExact && (
          <Text style={[styles.approxNoteText, { color: colors.textMuted }]}>
            {t('ui.active_workout.plate_calc_superset_approx_note', {
              actual: plan.actualWeight,
              unit: weightUnit,
            })}
          </Text>
        )}

        <View style={[styles.supersetBarVisualizer, { borderColor: colors.border }]}>
          <View style={{ width: 8, height: '100%', backgroundColor: '#666' }} />
          <View style={styles.barShaft}>
            {commonPlates.map((p, i) => {
              const spec = getPlateVisualSpec(p, weightUnit, colors.primary);
              return (
                <View
                  key={`c-${i}`}
                  style={[
                    styles.plateVisual,
                    { height: Math.round(spec.height * 0.8), width: 22, backgroundColor: spec.color },
                  ]}
                />
              );
            })}
            {commonPlates.length > 0 && plan.extraPlates.length > 0 && (
              <View style={[styles.sleeveDivider, { backgroundColor: colors.primary }]} />
            )}
            {plan.extraPlates.map((p, i) => {
              const spec = getPlateVisualSpec(p, weightUnit, colors.primary);
              return (
                <View
                  key={`e-${i}`}
                  style={[
                    styles.plateVisual,
                    styles.extraPlateVisual,
                    {
                      height: Math.round(spec.height * 0.8),
                      width: 22,
                      backgroundColor: spec.color,
                      borderColor: colors.primary,
                    },
                  ]}
                />
              );
            })}
          </View>
        </View>

        <Text style={[styles.supersetBreakdownText, { color: colors.textMuted }]}>
          {commonGroups.length > 0 ? formatPlateGroups(commonGroups) : t('ui.active_workout.plate_calc_superset_none')}
          {extraGroups.length > 0 ? `  |  + ${formatPlateGroups(extraGroups)}` : ''}
        </Text>
      </View>
    );
  };

  return (
    <Modal visible={visible} animationType="slide" transparent={true} onRequestClose={handleClose}>
      <View style={styles.modalOverlay}>
        <View style={[styles.modalContent, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.modalHeader}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {t('ui.active_workout.plate_calc_title')}
            </Text>
            <TouchableOpacity
              onPress={handleClose}
              style={styles.closeBtn}
              hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
            >
              <Ionicons name="close" size={24} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          {/* モード切替タブ */}
          <View style={[styles.modeSwitcher, { backgroundColor: colors.background, borderColor: colors.border }]}>
            {(['standard', 'superset'] as PlateCalcMode[]).map((tab) => {
              const active = mode === tab;
              return (
                <TouchableOpacity
                  key={tab}
                  style={[
                    styles.modeTab,
                    active && { backgroundColor: colors.primary },
                  ]}
                  onPress={() => {
                    markInteracted();
                    setMode(tab);
                  }}
                >
                  <Text
                    style={[
                      styles.modeTabText,
                      { color: active ? '#ffffff' : colors.textMuted },
                    ]}
                  >
                    {tab === 'standard'
                      ? t('ui.active_workout.plate_calc_mode_standard')
                      : t('ui.active_workout.plate_calc_mode_superset')}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.scrollBody}
          >
            {mode === 'standard' ? (
              <View style={[styles.calcResultContainer, { backgroundColor: colors.background, borderColor: colors.border }]}>
                <Text style={[styles.calcResultText, { color: colors.primary }]}>
                  {totalPlateWeight} {weightUnit}
                </Text>
                <Text style={[styles.calcFormulaText, { color: colors.textMuted }]}>
                  {t('ui.active_workout.plate_calc_bar_weight')} {plateCalcBar}
                  {weightUnit} + {t('ui.active_workout.plate_calc_add_plates')}{' '}
                  {platesOnOneSide.reduce((a, b) => a + b, 0)}
                  {weightUnit} × 2
                </Text>
              </View>
            ) : (
              /* スーパーセット目標重量入力 */
              <View style={{ marginBottom: 14 }}>
                <View style={styles.supersetInputRow}>
                  <View style={styles.supersetInputCol}>
                    <Text style={[styles.inputLabel, { color: colors.textMuted }]}>
                      {t('ui.active_workout.plate_calc_superset_weight1')} ({weightUnit})
                    </Text>
                    <TextInput
                      style={[
                        styles.supersetWeightInput,
                        { backgroundColor: colors.background, color: colors.text, borderColor: colors.border },
                      ]}
                      keyboardType="decimal-pad"
                      selectTextOnFocus
                      placeholder={t('ui.active_workout.plate_calc_superset_weight_placeholder', {
                        example: weightUnit === 'lbs' ? '95' : '27.5',
                      })}
                      placeholderTextColor={colors.textMuted}
                      value={weight1Text}
                      onChangeText={(val) => {
                        if (val === '' || DECIMAL_INPUT_REGEX.test(val)) {
                          markInteracted();
                          setWeight1Text(val);
                        }
                      }}
                    />
                  </View>

                  <View style={styles.supersetInputCol}>
                    <Text style={[styles.inputLabel, { color: colors.textMuted }]}>
                      {t('ui.active_workout.plate_calc_superset_weight2')} ({weightUnit})
                    </Text>
                    <TextInput
                      style={[
                        styles.supersetWeightInput,
                        { backgroundColor: colors.background, color: colors.text, borderColor: colors.border },
                      ]}
                      keyboardType="decimal-pad"
                      selectTextOnFocus
                      placeholder={t('ui.active_workout.plate_calc_superset_weight_placeholder', {
                        example: weightUnit === 'lbs' ? '185' : '67.5',
                      })}
                      placeholderTextColor={colors.textMuted}
                      value={weight2Text}
                      onChangeText={(val) => {
                        if (val === '' || DECIMAL_INPUT_REGEX.test(val)) {
                          markInteracted();
                          setWeight2Text(val);
                        }
                      }}
                    />
                  </View>
                </View>

                {(weight1Text !== '' || weight2Text !== '') && (
                  <View style={styles.supersetClearRow}>
                    <TouchableOpacity
                      onPress={() => {
                        markInteracted();
                        setWeight1Text('');
                        setWeight2Text('');
                      }}
                      hitSlop={{ top: 6, bottom: 6, left: 8, right: 8 }}
                    >
                      <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: '600' }}>
                        {t('ui.active_workout.plate_calc_clear')}
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            )}

            {/* バーの選択（共通） */}
            <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>
              {t('ui.active_workout.plate_calc_bar_weight')}
            </Text>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 }}>
              {barPresets.map((w) => {
                const isActive = !isCustomBar && plateCalcBar === w;
                return (
                  <TouchableOpacity
                    key={w}
                    style={[
                      styles.barBtn,
                      { backgroundColor: colors.background, borderColor: colors.border },
                      isActive && [styles.barBtnActive, { borderColor: colors.primary }],
                    ]}
                    onPress={() => {
                      markInteracted();
                      setIsCustomBar(false);
                      setPlateCalcBar(w);
                    }}
                  >
                    <Text
                      style={[
                        styles.barBtnText,
                        { color: colors.textMuted },
                        isActive && { color: colors.primary },
                      ]}
                    >
                      {w} {weightUnit}
                    </Text>
                  </TouchableOpacity>
                );
              })}
              <TouchableOpacity
                style={[
                  styles.barBtn,
                  { backgroundColor: colors.background, borderColor: colors.border },
                  isCustomBar && [styles.barBtnActive, { borderColor: colors.primary }],
                ]}
                onPress={() => {
                  markInteracted();
                  setIsCustomBar(true);
                  setPlateCalcBar(parseFloat(customBarText) || 0);
                }}
              >
                <Text
                  style={[
                    styles.barBtnText,
                    { color: colors.textMuted },
                    isCustomBar && { color: colors.primary },
                  ]}
                >
                  {t('ui.active_workout.plate_calc_bar_custom')}
                </Text>
              </TouchableOpacity>
            </View>

            {isCustomBar && (
              <TextInput
                style={[
                  styles.modalInput,
                  { backgroundColor: colors.background, color: colors.text, borderColor: colors.border },
                ]}
                keyboardType="decimal-pad"
                placeholder={t('ui.active_workout.plate_calc_bar_custom_placeholder')}
                placeholderTextColor={colors.textMuted}
                value={customBarText}
                onChangeText={(val) => {
                  if (val === '' || DECIMAL_INPUT_REGEX.test(val)) {
                    markInteracted();
                    setCustomBarText(val);
                    setPlateCalcBar(val !== '' && val !== '.' ? parseFloat(val) : 0);
                  }
                }}
              />
            )}

            {mode === 'standard' ? (
              <>
                <View style={[styles.barVisualizer, { borderColor: colors.border }]}>
                  <View style={{ width: 10, height: '100%', backgroundColor: '#666' }} />
                  <View style={styles.barShaft}>
                    {platesOnOneSide.map((p, i) => {
                      const spec = getPlateVisualSpec(p, weightUnit, colors.primary);
                      const slopY = Math.max(0, (56 - spec.height) / 2);
                      return (
                        <TouchableOpacity
                          key={i}
                          onPress={() => {
                            markInteracted();
                            setPlatesOnOneSide((prev) => prev.filter((_, index) => index !== i));
                          }}
                          activeOpacity={0.7}
                          hitSlop={{ top: slopY, bottom: slopY, left: 4, right: 4 }}
                          style={[
                            styles.plateVisual,
                            { height: spec.height, width: spec.width, backgroundColor: spec.color },
                          ]}
                        />
                      );
                    })}
                  </View>
                </View>

                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <Text style={[styles.sectionTitle, { color: colors.textMuted, marginBottom: 0 }]}>
                    {t('ui.active_workout.plate_calc_add_plates')}
                  </Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    {platesOnOneSide.length > 0 && (
                      <TouchableOpacity
                        onPress={() => {
                          markInteracted();
                          setPlatesOnOneSide([]);
                        }}
                        style={styles.undoBtn}
                        hitSlop={{ top: 6, bottom: 6, left: 8, right: 8 }}
                      >
                        <Text style={{ color: colors.textMuted, fontWeight: '600' }}>
                          {t('ui.active_workout.plate_calc_clear')}
                        </Text>
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity
                      onPress={() => {
                        markInteracted();
                        setPlatesOnOneSide((prev) => prev.slice(0, -1));
                      }}
                      disabled={platesOnOneSide.length === 0}
                      style={styles.undoBtn}
                      hitSlop={{ top: 6, bottom: 6, left: 8, right: 8 }}
                    >
                      <Text style={{ color: platesOnOneSide.length > 0 ? colors.danger : colors.textMuted, fontWeight: '600' }}>
                        {t('ui.active_workout.plate_calc_undo')}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 20 }}>
                  {availablePlates.map((w) => (
                    <TouchableOpacity
                      key={w}
                      style={[styles.plateBtn, { borderColor: colors.border }]}
                      onPress={() => {
                        markInteracted();
                        setPlatesOnOneSide((prev) => [...prev, w]);
                      }}
                    >
                      <Text style={[styles.plateBtnText, { color: colors.text }]}>+ {w}</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <TouchableOpacity
                  style={[styles.applyBtn, { backgroundColor: colors.primary }]}
                  onPress={() => handleApplyWeight(totalPlateWeight)}
                >
                  <Text style={styles.applyBtnText}>{t('ui.active_workout.plate_calc_apply_btn')}</Text>
                </TouchableOpacity>
              </>
            ) : (
              /* スーパーセット計算結果 */
              <>
                {!supersetResult ? (
                  <View
                    style={[
                      styles.hintBox,
                      { backgroundColor: colors.background, borderColor: colors.border },
                    ]}
                  >
                    <Ionicons name="swap-horizontal-outline" size={20} color={colors.primary} />
                    <Text style={[styles.hintText, { color: colors.textMuted }]}>
                      {t('ui.active_workout.plate_calc_superset_hint')}
                    </Text>
                  </View>
                ) : (
                  <>
                    {/* 付け外しガイドカード */}
                    <View
                      style={[
                        styles.guideCard,
                        { borderColor: colors.primary, backgroundColor: 'rgba(79, 172, 254, 0.08)' },
                      ]}
                    >
                      <View style={styles.guideHeader}>
                        <Text style={[styles.guideTitle, { color: colors.primary }]}>
                          {t('ui.active_workout.plate_calc_superset_summary_title')}
                        </Text>
                        <View style={[styles.changesBadge, { backgroundColor: colors.primary }]}>
                          <Text style={styles.changesBadgeText}>
                            {t('ui.active_workout.plate_calc_superset_changes_badge', {
                              perSide: supersetResult.changesPerSide,
                              total: supersetResult.totalChangesBothSides,
                            })}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.guideBlock}>
                        <Text style={[styles.guideSubLabel, { color: colors.textMuted }]}>
                          {t('ui.active_workout.plate_calc_superset_common_label')}
                        </Text>
                        {renderPlateChips(groupPlatesSummary(supersetResult.commonPlates), false)}
                      </View>

                      {supersetResult.mode === 'same' ? (
                        <Text style={[styles.sameWeightText, { color: colors.success }]}>
                          {t('ui.active_workout.plate_calc_superset_same_weight')}
                        </Text>
                      ) : supersetResult.mode === 'add_only' ? (
                        <View style={styles.guideBlock}>
                          {(() => {
                            const heavyPlan =
                              supersetResult.weight1.extraPlates.length > 0
                                ? supersetResult.weight1
                                : supersetResult.weight2;
                            return (
                              <>
                                <Text style={[styles.guideSubLabel, { color: colors.text }]}>
                                  {t('ui.active_workout.plate_calc_superset_add_only_desc', {
                                    target: heavyPlan.actualWeight,
                                    unit: weightUnit,
                                  })}
                                </Text>
                                {renderPlateChips(groupPlatesSummary(heavyPlan.extraPlates), true)}
                              </>
                            );
                          })()}
                        </View>
                      ) : (
                        <>
                          <View style={styles.guideBlock}>
                            <Text style={[styles.guideSubLabel, { color: colors.text }]}>
                              {t('ui.active_workout.plate_calc_superset_outer_desc', {
                                target: supersetResult.weight1.actualWeight,
                                unit: weightUnit,
                              })}
                            </Text>
                            {supersetResult.weight1.extraPlates.length > 0 ? (
                              renderPlateChips(groupPlatesSummary(supersetResult.weight1.extraPlates), true)
                            ) : (
                              <Text style={[styles.emptyPlateText, { color: colors.textMuted }]}>
                                {t('ui.active_workout.plate_calc_superset_no_extra')}
                              </Text>
                            )}
                          </View>
                          <View style={styles.guideBlock}>
                            <Text style={[styles.guideSubLabel, { color: colors.text }]}>
                              {t('ui.active_workout.plate_calc_superset_outer_desc', {
                                target: supersetResult.weight2.actualWeight,
                                unit: weightUnit,
                              })}
                            </Text>
                            {supersetResult.weight2.extraPlates.length > 0 ? (
                              renderPlateChips(groupPlatesSummary(supersetResult.weight2.extraPlates), true)
                            ) : (
                              <Text style={[styles.emptyPlateText, { color: colors.textMuted }]}>
                                {t('ui.active_workout.plate_calc_superset_no_extra')}
                              </Text>
                            )}
                          </View>
                        </>
                      )}
                    </View>

                    {/* 2つのバーベル可視化カード */}
                    <View style={{ gap: 10 }}>
                      {renderSupersetBarCard(
                        t('ui.active_workout.plate_calc_superset_weight1'),
                        supersetResult.weight1,
                        supersetResult.commonPlates
                      )}
                      {renderSupersetBarCard(
                        t('ui.active_workout.plate_calc_superset_weight2'),
                        supersetResult.weight2,
                        supersetResult.commonPlates
                      )}
                    </View>
                  </>
                )}
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'center', alignItems: 'center' },
  modalContent: { width: '92%', borderRadius: 16, borderWidth: 1, padding: 16, maxHeight: '90%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  closeBtn: { minWidth: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  modalTitle: { fontSize: 18, fontWeight: 'bold' },
  modeSwitcher: {
    flexDirection: 'row',
    borderRadius: 10,
    borderWidth: 1,
    padding: 4,
    marginBottom: 12,
    gap: 4,
  },
  modeTab: {
    flex: 1,
    minHeight: 38,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeTabText: { fontSize: 13, fontWeight: '700' },
  scrollBody: { paddingBottom: 4 },
  modalInput: { padding: 12, borderRadius: 8, fontSize: 16, borderWidth: 1, marginBottom: 12 },
  calcResultContainer: { alignItems: 'center', padding: 16, borderRadius: 12, borderWidth: 1, marginBottom: 12 },
  calcResultText: { fontSize: 34, fontWeight: 'bold', marginBottom: 4 },
  calcFormulaText: { fontSize: 13 },
  sectionTitle: { fontSize: 13, marginBottom: 8, fontWeight: 'bold' },
  barBtn: {
    flex: 1,
    marginHorizontal: 3,
    minHeight: 44,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  barBtnActive: { backgroundColor: 'rgba(79, 172, 254, 0.12)' },
  barBtnText: { fontSize: 13, fontWeight: 'bold' },
  barVisualizer: {
    height: 60,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
    backgroundColor: '#000',
    borderRadius: 8,
    borderWidth: 1,
    overflow: 'hidden',
  },
  barShaft: {
    flex: 1,
    height: 16,
    backgroundColor: '#888',
    flexDirection: 'row',
    justifyContent: 'flex-start',
    alignItems: 'center',
  },
  plateVisual: { marginHorizontal: 1, borderRadius: 2 },
  extraPlateVisual: { borderWidth: 1.5 },
  sleeveDivider: { width: 2, height: 42, marginHorizontal: 3, borderRadius: 1 },
  undoBtn: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 8 },
  plateBtn: {
    minHeight: 44,
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 8,
    borderWidth: 1,
    minWidth: '22%',
    alignItems: 'center',
  },
  plateBtnText: { fontWeight: 'bold', fontSize: 14 },
  applyBtn: { minHeight: 48, paddingVertical: 12, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  applyBtnText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  supersetInputRow: { flexDirection: 'row', gap: 10 },
  supersetInputCol: { flex: 1 },
  supersetClearRow: { alignItems: 'flex-end', marginTop: 6 },
  inputLabel: { fontSize: 12, fontWeight: '600', marginBottom: 6 },
  supersetWeightInput: {
    minHeight: 46,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  hintBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 4,
  },
  hintText: { flex: 1, fontSize: 13, lineHeight: 19 },
  guideCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    marginBottom: 12,
    gap: 10,
  },
  guideHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  guideTitle: { fontSize: 14, fontWeight: 'bold' },
  changesBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  changesBadgeText: { color: '#ffffff', fontSize: 11, fontWeight: 'bold' },
  guideBlock: { gap: 6 },
  guideSubLabel: { fontSize: 12, fontWeight: '600' },
  plateChipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  plateChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  plateChipText: { fontSize: 13, fontWeight: 'bold' },
  emptyPlateText: { fontSize: 12 },
  sameWeightText: { fontSize: 13, fontWeight: '600' },
  supersetWeightCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  supersetWeightHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  supersetWeightTitleRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  supersetWeightLabel: { fontSize: 12, fontWeight: '600' },
  supersetWeightValue: { fontSize: 17, fontWeight: 'bold' },
  miniApplyBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
    minHeight: 30,
    justifyContent: 'center',
  },
  miniApplyBtnText: { fontSize: 12, fontWeight: '700' },
  approxNoteText: { fontSize: 11 },
  supersetBarVisualizer: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#000',
    borderRadius: 8,
    borderWidth: 1,
    overflow: 'hidden',
  },
  supersetBreakdownText: { fontSize: 12 },
});
