import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { Stack, useNavigation } from 'expo-router';
import { useIsFocused } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '../../src/theme';
import { useBodyStore } from '../../src/store/bodyStore';
import { useLifelogStore } from '../../src/store/lifelogStore';
import { useGoogleDriveSyncStore } from '../../src/store/googleDriveSyncStore';
import { BodyCompositionLog } from '../../src/types/bodyComposition';
import { BodyHistoryMetric } from '../../src/utils/bodyCalculators';
import { PanGestureHandler } from 'react-native-gesture-handler';
import { useFeatureSwipe } from '../../src/hooks/useFeatureSwipe';

// Components
import BodySummaryCard from '../../components/body/BodySummaryCard';
import NavyFatCalculatorCard from '../../components/body/NavyFatCalculatorCard';
import CaseyLimitCalculatorCard from '../../components/body/CaseyLimitCalculatorCard';
import PotentialGaugeCard from '../../components/body/PotentialGaugeCard';
import BodyMeasurementModal from '../../components/body/BodyMeasurementModal';
import BodyGuideModal from '../../components/body/BodyGuideModal';
import BodyMarkdownImportModal from '../../components/body/BodyMarkdownImportModal';
import { LifelogHistoryTab } from '../../components/history/LifelogHistoryTab';
import { FeatureClassBar } from '../../components/FeatureClassBar';

export default function BodyCompositionScreen() {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const isFocused = useIsFocused();
  const { t } = useTranslation();
  const { panHandlerProps } = useFeatureSwipe('/lifelog/body');

  // Zustand Store Selectors (Performance optimization)
  const currentLog = useBodyStore((state) => state.currentLog);
  const latestLog = useBodyStore((state) => state.latestLog);
  const historyLogs = useBodyStore((state) => state.historyLogs);
  const isLoading = useBodyStore((state) => state.isLoading);
  const isHealthSyncing = useBodyStore((state) => state.isHealthSyncing);
  const syncError = useBodyStore((state) => state.syncError);

  const loadBodyData = useBodyStore((state) => state.loadBodyData);
  const saveBodyLog = useBodyStore((state) => state.saveBodyLog);
  const saveLastMeasurements = useBodyStore((state) => state.saveLastMeasurements);
  const deleteBodyLog = useBodyStore((state) => state.deleteBodyLog);
  const syncWithHealthConnect = useBodyStore((state) => state.syncWithHealthConnect);

  // LifelogStore (currentDate sync)
  const lifelogDate = useLifelogStore((state) => state.currentDate);
  const appliedRevision = useGoogleDriveSyncStore((state) => state.appliedRevision);

  // Date State (YYYY-MM-DD)
  const getTodayStr = () => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  const normalizeDateStr = (rawDate?: string | null) => {
    if (!rawDate) return getTodayStr();
    return rawDate.replace(/\//g, '-');
  };

  const [selectedDate, setSelectedDate] = useState(normalizeDateStr(lifelogDate));
  const [showHistoryTab, setShowHistoryTab] = useState(false);
  const [historyInitialMetric, setHistoryInitialMetric] = useState<BodyHistoryMetric>('weight');
  const [showEditModal, setShowEditModal] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [showMdImportModal, setShowMdImportModal] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // 日付切替 (前日 / 翌日)
  const changeDateOffset = (offsetDays: number) => {
    const parts = selectedDate.split('-');
    const base =
      parts.length === 3
        ? new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10))
        : new Date();
    base.setDate(base.getDate() + offsetDays);
    const y = base.getFullYear();
    const m = String(base.getMonth() + 1).padStart(2, '0');
    const d = String(base.getDate()).padStart(2, '0');
    setSelectedDate(`${y}-${m}-${d}`);
  };

  // 画面フォーカス時・日付変更時・GoogleドライブAI提案反映時のデータ読み込み
  useEffect(() => {
    if (!isFocused) return;
    loadBodyData(selectedDate);
  }, [isFocused, selectedDate, appliedRevision, loadBodyData]);

  // 手動リフレッシュ
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadBodyData(selectedDate);
    setRefreshing(false);
  }, [selectedDate, loadBodyData]);

  // Health Connect 同期ハンドラー
  const handleSyncHealthConnect = async () => {
    const success = await syncWithHealthConnect(selectedDate);
    if (success) {
      Alert.alert('同期完了', 'Health Connectから最新の体組成データを取得・反映しました。');
    } else if (syncError) {
      Alert.alert('同期エラー', syncError);
    }
  };

  // 米海軍式からの体脂肪率反映ハンドラー
  const handleApplyNavyFat = async (
    bodyFatRate: number,
    neck: number,
    waist: number,
    hip?: number,
    height?: number
  ) => {
    try {
      const weight = currentLog?.weight ?? latestLog?.weight ?? null;
      const lbm =
        weight !== null ? Number((weight * (1 - bodyFatRate / 100)).toFixed(1)) : null;

      await saveBodyLog({
        date: selectedDate,
        body_fat_rate: bodyFatRate,
        neck,
        waist,
        hip: hip ?? null,
        height: height ?? currentLog?.height ?? latestLog?.height ?? null,
        lbm,
        source: 'navy_calc',
      });

      saveLastMeasurements({
        neck,
        waist,
        hip: hip ?? null,
        ...(height ? { height } : {}),
      });

      const cmParts = [
        `首回り ${neck}cm`,
        `ウエスト ${waist}cm`,
        ...(hip ? [`ヒップ ${hip}cm`] : []),
      ];
      Alert.alert(
        '反映完了',
        `体脂肪率 ${bodyFatRate}% とサイズ（${cmParts.join(' / ')}）を ${selectedDate} の記録に保存しました。`
      );
    } catch (e: any) {
      Alert.alert('保存エラー', e.message || '体脂肪率の保存に失敗しました');
    }
  };

  // 米海軍式カードからのサイズ(cm)のみ保存ハンドラー（既存の体脂肪率を保持）
  const handleSaveNavyCmOnly = async (
    neck: number,
    waist: number,
    hip?: number,
    height?: number
  ) => {
    try {
      await saveBodyLog({
        date: selectedDate,
        neck,
        waist,
        hip: hip ?? null,
        height: height ?? currentLog?.height ?? latestLog?.height ?? null,
        ...(currentLog ? {} : { source: 'manual' }),
      });

      saveLastMeasurements({
        neck,
        waist,
        hip: hip ?? null,
        ...(height ? { height } : {}),
      });

      const cmParts = [
        `首回り ${neck}cm`,
        `ウエスト ${waist}cm`,
        ...(hip ? [`ヒップ ${hip}cm`] : []),
      ];
      Alert.alert(
        '保存完了',
        `サイズ（${cmParts.join(' / ')}）を ${selectedDate} の記録に保存しました。`
      );
    } catch (e: any) {
      Alert.alert('保存エラー', e.message || 'サイズの保存に失敗しました');
    }
  };

  // ケーシーバット骨格サイズの保存ハンドラー
  const handleSaveCaseyMeasurements = async (
    wrist: number,
    ankle: number,
    targetFatRate?: number,
    height?: number
  ) => {
    try {
      await saveBodyLog({
        date: selectedDate,
        wrist,
        ankle,
        height: height ?? currentLog?.height ?? latestLog?.height ?? null,
      });

      saveLastMeasurements({
        wrist,
        ankle,
        targetFatRate: targetFatRate ?? 10,
        ...(height ? { height } : {}),
      });

      Alert.alert('保存完了', '手首囲・足首囲・想定体脂肪率・身長を保存しました。');
    } catch (e: any) {
      Alert.alert('保存エラー', e.message || '測定値の保存に失敗しました');
    }
  };

  return (
    <PanGestureHandler {...panHandlerProps}>
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <Stack.Screen
          options={{
            title: '体組成 ＆ 筋肥大限界',
            headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.text,
          headerTitleStyle: { fontWeight: 'bold' },
          headerRight: () => (
            <View style={{ flexDirection: 'row', alignItems: 'center', marginRight: 8 }}>
              <TouchableOpacity
                onPress={() => setShowMdImportModal(true)}
                style={{ minWidth: 40, minHeight: 40, padding: 8, marginRight: 2, alignItems: 'center', justifyContent: 'center' }}
                activeOpacity={0.7}
              >
                <Ionicons name="document-text-outline" size={22} color={colors.primary} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  setHistoryInitialMetric('weight');
                  setShowHistoryTab((prev) => !prev);
                }}
                style={{ minWidth: 40, minHeight: 40, padding: 8, marginRight: 2, alignItems: 'center', justifyContent: 'center' }}
                activeOpacity={0.7}
              >
                <Ionicons
                  name={showHistoryTab ? 'speedometer-outline' : 'stats-chart-outline'}
                  size={22}
                  color={colors.primary}
                />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setShowGuideModal(true)}
                style={{ minWidth: 40, minHeight: 40, padding: 8, alignItems: 'center', justifyContent: 'center' }}
                activeOpacity={0.7}
              >
                <Ionicons name="help-circle-outline" size={22} color={colors.primary} />
              </TouchableOpacity>
            </View>
          ),
        }}
      />

      {/* Date Header Switcher (メイン画面表示時のみ) */}
      {!showHistoryTab && (
        <>
          <View style={styles.dateBar}>
            <TouchableOpacity
              style={styles.dateArrowBtn}
              onPress={() => changeDateOffset(-1)}
              activeOpacity={0.6}
            >
              <Ionicons name="chevron-back" size={20} color={colors.text} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.dateCenterBtn}
              onPress={() => setSelectedDate(getTodayStr())}
              activeOpacity={0.7}
            >
              <Text style={styles.dateMainText}>{selectedDate}</Text>
              {selectedDate === getTodayStr() && <Text style={styles.todayBadge}>今日</Text>}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.dateArrowBtn}
              onPress={() => changeDateOffset(1)}
              activeOpacity={0.6}
            >
              <Ionicons name="chevron-forward" size={20} color={colors.text} />
            </TouchableOpacity>
          </View>
          <FeatureClassBar featureId="body" />
        </>
      )}

      {/* Content View */}
      {showHistoryTab ? (
        /* 履歴・折れ線推移グラフトップ */
        <LifelogHistoryTab
          type="body"
          t={t}
          initialBodyMetric={historyInitialMetric}
        />
      ) : (
        /* メイン ダッシュボード タブ */
        <ScrollView
          style={styles.mainScroll}
          contentContainerStyle={styles.mainContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
          }
        >
          {/* 1. 今日の体組成カード */}
          <BodySummaryCard
            currentLog={currentLog}
            latestLog={latestLog}
            isHealthSyncing={isHealthSyncing}
            onSyncHealthConnect={handleSyncHealthConnect}
            onOpenEditModal={() => setShowEditModal(true)}
            onOpenGuideModal={() => setShowGuideModal(true)}
            onOpenMdImportModal={() => setShowMdImportModal(true)}
          />

          {/* 2. 限界到達度 ＆ ポテンシャル診断ゲージ */}
          <PotentialGaugeCard currentLog={currentLog} latestLog={latestLog} />

          {/* 3. 米海軍式 体脂肪率推定カード */}
          <NavyFatCalculatorCard
            selectedDate={selectedDate}
            currentLog={currentLog}
            latestLog={latestLog}
            historyLogs={historyLogs}
            onApplyBodyFat={handleApplyNavyFat}
            onSaveMeasurementsOnly={handleSaveNavyCmOnly}
            onOpenCmHistory={() => {
              setHistoryInitialMetric('waist');
              setShowHistoryTab(true);
            }}
            onOpenGuide={() => setShowGuideModal(true)}
          />

          {/* 4. ケーシー・バット博士 筋肥大限界モデル */}
          <CaseyLimitCalculatorCard
            currentLog={currentLog}
            latestLog={latestLog}
            onSaveMeasurements={handleSaveCaseyMeasurements}
            onOpenGuide={() => setShowGuideModal(true)}
          />
        </ScrollView>
      )}

      {/* 測定値編集モーダル */}
      <BodyMeasurementModal
        visible={showEditModal}
        date={selectedDate}
        currentLog={currentLog}
        latestLog={latestLog}
        onClose={() => setShowEditModal(false)}
        onSave={async (log) => {
          await saveBodyLog(log);
        }}
      />

      {/* 身体測定ガイドモーダル */}
      <BodyGuideModal visible={showGuideModal} onClose={() => setShowGuideModal(false)} />

      {/* 体組成 Markdown 取り込みモーダル */}
      <BodyMarkdownImportModal
        visible={showMdImportModal}
        selectedDate={selectedDate}
        onClose={() => setShowMdImportModal(false)}
      />
      </View>
    </PanGestureHandler>
  );
}

const createStyles = (colors: ReturnType<typeof useAppTheme>['colors']) => StyleSheet.create({
  dateBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.02)',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  dateArrowBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
  },
  dateCenterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 40,
    paddingHorizontal: 8,
    gap: 8,
  },
  dateMainText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: colors.text,
  },
  todayBadge: {
    fontSize: 12,
    color: colors.primary,
    backgroundColor: 'rgba(79, 172, 254, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    fontWeight: 'bold',
  },
  mainScroll: {
    flex: 1,
  },
  mainContent: {
    padding: 16,
    paddingBottom: 220,
  },
});
