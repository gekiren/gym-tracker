import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Switch, Alert, ActivityIndicator, TextInput, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useAppTheme } from '../../src/theme';
import { ConfirmModal } from '../ui/ConfirmModal';
import {
  getObsidianSettings,
  saveObsidianSettings,
  requestVaultDirectoryPermission,
  exportAllDataToObsidian,
  syncLifelogToObsidianWithResult,
  parseScheduleTime,
  ObsidianSettings,
  ObsidianExportMode
} from '../../src/services/obsidianService';

type ExportItemKey =
  | 'exportWorkouts'
  | 'exportExercises'
  | 'exportWater'
  | 'exportTime'
  | 'exportHabits'
  | 'exportRoutines'
  | 'exportNutrition'
  | 'exportBodyComposition'
  | 'exportHealth';

type FolderKey =
  | 'vaultFolderName'
  | 'folderDaily'
  | 'folderWorkouts'
  | 'folderExercises'
  | 'folderWater'
  | 'folderTime'
  | 'folderHabits'
  | 'folderRoutines'
  | 'folderNutrition'
  | 'folderHealth';

const EXPORT_ITEMS: Array<{ key: ExportItemKey; label: string }> = [
  { key: 'exportWorkouts', label: '🏋️ 筋トレ' },
  { key: 'exportExercises', label: '💪 種目' },
  { key: 'exportWater', label: '💧 水分' },
  { key: 'exportTime', label: '⏱ 時間管理' },
  { key: 'exportHabits', label: '✅ 習慣' },
  { key: 'exportRoutines', label: '🔄 ルーティン' },
  { key: 'exportNutrition', label: '🍽️ 食事・栄養' },
  { key: 'exportBodyComposition', label: '⚖️ 体組成' },
  { key: 'exportHealth', label: '📊 ヘルス' },
];

const FOLDER_ITEMS: Array<{ key: FolderKey; label: string; placeholder: string }> = [
  { key: 'vaultFolderName', label: '📁 親フォルダ（Vault直下）', placeholder: 'TreNote (空欄でVault直下)' },
  { key: 'folderDaily', label: '📅 デイリーノート', placeholder: 'Daily' },
  { key: 'folderWorkouts', label: '🏋️ 筋トレ（ワークアウト）', placeholder: 'Workouts' },
  { key: 'folderExercises', label: '💪 筋トレ（種目）', placeholder: 'Exercises' },
  { key: 'folderWater', label: '💧 水分補給', placeholder: 'Water' },
  { key: 'folderTime', label: '⏱ 時間管理', placeholder: 'Time' },
  { key: 'folderHabits', label: '✅ 習慣', placeholder: 'Habits' },
  { key: 'folderRoutines', label: '🔄 ルーティン', placeholder: 'Routines' },
  { key: 'folderNutrition', label: '🍽️ 食事・栄養', placeholder: 'Nutrition' },
  { key: 'folderHealth', label: '📊 ヘルスケア', placeholder: 'Health' },
];

interface ObsidianSectionProps {
  t: (key: string, options?: any) => string;
}

export const ObsidianSection: React.FC<ObsidianSectionProps> = ({ t }) => {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const isAndroid = Platform.OS === 'android';

  const [settings, setSettings] = useState<ObsidianSettings | null>(null);
  const [scheduleTimeInput, setScheduleTimeInput] = useState('22:00');
  const [isLoading, setIsLoading] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [isFoldersExpanded, setIsFoldersExpanded] = useState(true);
  const [showExportConfirm, setShowExportConfirm] = useState(false);

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    setIsLoading(true);
    const data = await getObsidianSettings();
    setSettings(data);
    setScheduleTimeInput(data.scheduleTime || '22:00');
    setIsLoading(false);
  };

  const handleToggleEnabled = async (val: boolean) => {
    if (!settings) return;
    if (val && !settings.vaultUri) {
      // フォルダ未選択の場合は許可をリクエスト
      const uri = await requestVaultDirectoryPermission();
      if (!uri) {
        Alert.alert('情報', 'Obsidian Vault フォルダが選択されなかったため、連携は無効のままです。');
        return;
      }
    }
    const updated = { ...settings, enabled: val };
    setSettings(updated);
    await saveObsidianSettings({ enabled: val });
  };

  const handleSelectFolder = async () => {
    const uri = await requestVaultDirectoryPermission();
    if (uri) {
      const updated = { ...settings!, vaultUri: uri, enabled: true };
      setSettings(updated);
      Alert.alert('設定完了', 'Obsidian Vault フォルダが正常に設定されました。');
    }
  };

  const handleChangeMode = async (mode: ObsidianExportMode) => {
    if (!settings) return;
    const updated = { ...settings, exportMode: mode };
    setSettings(updated);
    await saveObsidianSettings({ exportMode: mode });
  };

  const handleToggleSyncOnLaunch = async (val: boolean) => {
    if (!settings) return;
    const updated = { ...settings, syncOnLaunch: val };
    setSettings(updated);
    await saveObsidianSettings({ syncOnLaunch: val });
  };

  const handleChangeScheduleTime = (val: string) => {
    setScheduleTimeInput(val);
    const parsed = parseScheduleTime(val);
    if (parsed.isValid && /^\d{2}:\d{2}$/.test(val.trim()) && settings && parsed.formatted !== settings.scheduleTime) {
      setSettings({ ...settings, scheduleTime: parsed.formatted });
      saveObsidianSettings({ scheduleTime: parsed.formatted });
    }
  };

  const handleCommitScheduleTime = async () => {
    if (!settings) return;
    const parsed = parseScheduleTime(scheduleTimeInput);
    if (!parsed.isValid) {
      const fallback = parseScheduleTime(settings.scheduleTime).formatted;
      setScheduleTimeInput(fallback);
      Alert.alert('時刻形式エラー', '時刻は HH:MM 形式（00:00 〜 23:59）で入力してください。');
      return;
    }
    setScheduleTimeInput(parsed.formatted);
    if (parsed.formatted !== settings.scheduleTime) {
      const updated = { ...settings, scheduleTime: parsed.formatted };
      setSettings(updated);
      await saveObsidianSettings({ scheduleTime: parsed.formatted });
    }
  };

  const handleToggleExportItem = async (itemKey: ExportItemKey, val: boolean) => {
    if (!settings) return;
    const updated = { ...settings, [itemKey]: val };
    setSettings(updated);
    await saveObsidianSettings({ [itemKey]: val });
  };

  const handleUpdateFolder = async (folderKey: FolderKey, val: string) => {
    if (!settings) return;
    const updated = { ...settings, [folderKey]: val };
    setSettings(updated);
    await saveObsidianSettings({ [folderKey]: val });
  };

  const handleManualSyncNow = async () => {
    if (!settings || !settings.vaultUri) {
      Alert.alert('エラー', 'Obsidian Vault フォルダを選択してください。');
      return;
    }
    setIsExporting(true);
    try {
      const result = await syncLifelogToObsidianWithResult(true);
      if (result.status === 'success') {
        Alert.alert('完了', '本日のログを Obsidian Vault へ正常に同期しました！');
      } else if (result.status === 'no_data') {
        Alert.alert('情報', '本日同期する新しいログがありませんでした。');
      } else if (result.status === 'error') {
        Alert.alert(
          'エラー',
          result.error || 'Obsidian Vault への書き込みに失敗しました。保存先フォルダを再選択してください。'
        );
      }
    } catch (e: any) {
      Alert.alert('エラー', '同期中にエラーが発生しました: ' + e.message);
    } finally {
      setIsExporting(false);
      await loadSettings();
    }
  };

  const handleExportAll = async () => {
    if (!settings || !settings.vaultUri) {
      Alert.alert('エラー', 'Obsidian Vault フォルダを選択してください。');
      return;
    }

    setShowExportConfirm(true);
  };

  const handleExecuteExport = async () => {
    setShowExportConfirm(false);
    setIsExporting(true);
    try {
      const res = await exportAllDataToObsidian();
      const d = res.details;
      const prefix = settings?.vaultFolderName?.trim() ? `${settings.vaultFolderName.trim()}/` : '';
      const msg =
        `一括エクスポートが完了しました！\n\n` +
        `【出力フォルダ別内訳】\n` +
        `📅 デイリー (${prefix}${settings?.folderDaily}): ${d.dailyCount}件\n` +
        `🏋️ 筋トレ (${prefix}${settings?.folderWorkouts}): ${d.workoutsCount}件\n` +
        `💪 種目 (${prefix}${settings?.folderExercises}): ${d.exercisesCount}件\n` +
        `💧 水分 (${prefix}${settings?.folderWater}): ${d.waterCount}件\n` +
        `⏱ 時間 (${prefix}${settings?.folderTime}): ${d.timeCount}件\n` +
        `✅ 習慣 (${prefix}${settings?.folderHabits}): ${d.habitsCount}件\n` +
        `🔄 ルーティン (${prefix}${settings?.folderRoutines}): ${d.routinesCount}件\n` +
        `🍽️ 食事・栄養 (${prefix}${settings?.folderNutrition}): ${d.nutritionCount}件\n` +
        `📊 ヘルス (${prefix}${settings?.folderHealth})\n\n` +
        `総出力ファイル数: ${res.successCount}件` +
        (res.skippedCount > 0 ? ` / 変更なしスキップ: ${res.skippedCount}件` : '') +
        (res.failCount > 0 ? ` (失敗: ${res.failCount}件)` : '');
      Alert.alert('完了', msg);
    } catch (e: any) {
      Alert.alert('エラー', e.message);
    } finally {
      setIsExporting(false);
      await loadSettings();
    }
  };

  if (isLoading || !settings) {
    return (
      <View style={styles.card}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  const decodeUriName = (uri: string) => {
    if (!uri) return '未設定';
    try {
      const decoded = decodeURIComponent(uri);
      const parts = decoded.split(':');
      return parts[parts.length - 1] || '選択済みフォルダ';
    } catch (_) {
      return '選択済みフォルダ';
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={styles.headerLeft}>
          <Ionicons name="document-text" size={22} color={colors.primary} />
          <Text style={styles.cardTitle}>Obsidian 自動連携・蓄積</Text>
        </View>
        {isAndroid && (
          <Switch
            value={settings.enabled}
            onValueChange={handleToggleEnabled}
            trackColor={{ false: colors.border, true: colors.primary }}
            thumbColor="#ffffff"
          />
        )}
      </View>

      <Text style={styles.description}>
        筋トレや水分、時間管理、食事などのログを、お使いの Obsidian Vault に Markdown ノートとして自動連携・蓄積します。日別ノートは YYYY/MM フォルダに自動整理されます。
      </Text>

      {!isAndroid ? (
        <View style={styles.unsupportedBanner}>
          <Ionicons name="information-circle-outline" size={20} color={colors.primary} />
          <View style={styles.statusTextContainer}>
            <Text style={styles.unsupportedTitle}>Android 専用機能（iOS / Web 非対応）</Text>
            <Text style={styles.unsupportedText}>
              Obsidian Vault への自動ファイル書き出し（Storage Access Framework）は Android 版限定です。iOS では上部の「日次ログ Markdown 出力（ファイル共有）」や「Googleドライブ AI双方向同期」をご利用ください。
            </Text>
          </View>
        </View>
      ) : (
        <>
          {/* Sync Status Badge */}
          {settings.enabled && settings.lastSyncStatus === 'error' && (
            <View style={styles.errorStatusBadge}>
              <Ionicons name="alert-circle" size={20} color="#ff453a" />
              <View style={styles.statusTextContainer}>
                <Text style={styles.errorStatusTitle}>直前の自動同期に失敗しました</Text>
                <Text style={styles.errorStatusText} numberOfLines={3}>
                  {settings.lastSyncError || 'フォルダへのアクセス権限または設定を確認してください。'}
                </Text>
              </View>
            </View>
          )}

          {settings.enabled && settings.lastSyncStatus === 'success' && settings.lastSyncTimestamp > 0 && (
            <View style={styles.successStatusBadge}>
              <Ionicons name="checkmark-circle" size={16} color="#30d158" />
              <Text style={styles.successStatusText}>
                最終同期成功: {new Date(settings.lastSyncTimestamp).toLocaleString('ja-JP')}
              </Text>
            </View>
          )}

          {/* Vault Directory Selector */}
          <TouchableOpacity style={styles.folderButton} onPress={handleSelectFolder}>
            <View style={styles.folderInfo}>
              <Ionicons name="folder-open-outline" size={20} color={colors.textMuted} />
              <View style={styles.folderTextContainer}>
                <Text style={styles.folderLabel}>保存先 Obsidian Vault (ルート)</Text>
                <Text style={styles.folderValue} numberOfLines={1}>
                  {decodeUriName(settings.vaultUri)}
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </TouchableOpacity>

          {/* Health Connect Button */}
          <TouchableOpacity
            style={[styles.folderButton, { marginTop: 10, borderColor: '#30d158' }]}
            onPress={() => router.push('/settings/health-connect')}
          >
            <View style={styles.folderInfo}>
              <Ionicons name="heart-circle-outline" size={22} color="#30d158" />
              <View style={styles.folderTextContainer}>
                <Text style={styles.folderLabel}>Health Connect 連携設定</Text>
                <Text style={styles.folderValue} numberOfLines={1}>
                  歩数・睡眠・心拍・体組成の権限確認 ＆ 送信
                </Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </TouchableOpacity>

          {settings.enabled && (
            <View style={styles.settingsSection}>
              {/* Mode Selector */}
              <Text style={styles.subTitle}>連携ノート形式</Text>
              <View style={styles.modeContainer}>
                <TouchableOpacity
                  style={[styles.modeButton, settings.exportMode === 'dedicated' && styles.modeButtonActive]}
                  onPress={() => handleChangeMode('dedicated')}
                >
                  <Text style={[styles.modeText, settings.exportMode === 'dedicated' && styles.modeTextActive]}>
                    専用デイリー
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.modeButton, settings.exportMode === 'append' && styles.modeButtonActive]}
                  onPress={() => handleChangeMode('append')}
                >
                  <Text style={[styles.modeText, settings.exportMode === 'append' && styles.modeTextActive]}>
                    既存ノート末尾追記
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Sync Triggers */}
              <Text style={styles.subTitle}>ライフログの同期タイミング</Text>
              <View style={styles.rowItem}>
                <Text style={styles.rowLabel}>アプリ起動時に同期</Text>
                <Switch
                  value={settings.syncOnLaunch}
                  onValueChange={handleToggleSyncOnLaunch}
                  trackColor={{ false: colors.border, true: colors.primary }}
                  thumbColor="#ffffff"
                />
              </View>

              <View style={[styles.rowItem, settings.syncOnLaunch && styles.rowItemDisabled]}>
                <View style={styles.rowLabelGroup}>
                  <Text style={styles.rowLabel}>定刻スケジュール指定</Text>
                  <Text style={styles.rowSubLabel}>
                    {settings.syncOnLaunch
                      ? '※「起動時に同期」がOFFのときに有効になります'
                      : '指定時刻を過ぎてアプリを起動/復帰した際に1日1回同期'}
                  </Text>
                </View>
                <TextInput
                  style={styles.timeInput}
                  value={scheduleTimeInput}
                  onChangeText={handleChangeScheduleTime}
                  onBlur={handleCommitScheduleTime}
                  onSubmitEditing={handleCommitScheduleTime}
                  editable={!settings.syncOnLaunch}
                  keyboardType="numbers-and-punctuation"
                  placeholder="22:00"
                  placeholderTextColor={colors.textMuted}
                  maxLength={5}
                />
              </View>

              {/* Target Data Items */}
              <Text style={styles.subTitle}>同期対象データ</Text>
              <View style={styles.chipContainer}>
                {EXPORT_ITEMS.map((item) => {
                  const active = settings[item.key];
                  return (
                    <TouchableOpacity
                      key={item.key}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => handleToggleExportItem(item.key, !active)}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>{item.label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Category Custom Folder Paths */}
              <TouchableOpacity
                style={styles.folderSectionHeader}
                onPress={() => setIsFoldersExpanded(!isFoldersExpanded)}
              >
                <View style={styles.folderHeaderLeft}>
                  <Ionicons name="folder-outline" size={16} color={colors.primary} />
                  <Text style={styles.folderHeaderTitle}>カテゴリ別保存先フォルダ設定</Text>
                </View>
                <Ionicons name={isFoldersExpanded ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textMuted} />
              </TouchableOpacity>

              {isFoldersExpanded && (
                <View style={styles.folderInputsContainer}>
                  {FOLDER_ITEMS.map((item) => (
                    <View key={item.key} style={styles.folderInputRow}>
                      <Text style={styles.folderInputLabel}>{item.label}</Text>
                      <TextInput
                        style={styles.folderTextInput}
                        value={settings[item.key]}
                        onChangeText={(val) => handleUpdateFolder(item.key, val)}
                        placeholder={item.placeholder}
                        placeholderTextColor="#666"
                      />
                    </View>
                  ))}
                </View>
              )}

              {/* Actions */}
              <View style={styles.actionButtonsContainer}>
                <TouchableOpacity
                  style={[styles.actionButton, styles.syncNowButton]}
                  onPress={handleManualSyncNow}
                  disabled={isExporting}
                >
                  <Ionicons name="refresh-outline" size={16} color="#fff" />
                  <Text style={styles.actionButtonText}>今すぐ同期</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.actionButton, styles.exportAllButton]}
                  onPress={handleExportAll}
                  disabled={isExporting}
                >
                  <Ionicons name="cloud-upload-outline" size={16} color="#fff" />
                  <Text style={styles.actionButtonText}>全ログ過去一括出力</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </>
      )}
      {/* 統一一括エクスポート確認モーダル */}
      <ConfirmModal
        visible={showExportConfirm}
        title="一括エクスポート確認"
        message="これまでのすべての筋トレログ、種目ノート、ライフログ（水分・時間・習慣・食事）、体組成、ルーティンを Obsidian Vault へエクスポートします。実行しますか？"
        confirmText="実行する"
        cancelText="キャンセル"
        type="info"
        icon="cloud-upload-outline"
        onConfirm={handleExecuteExport}
        onCancel={() => setShowExportConfirm(false)}
      />
    </View>
  );
};

const createStyles = (colors: ReturnType<typeof useAppTheme>['colors']) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.card,
      borderRadius: 12,
      padding: 16,
      marginBottom: 16,
      borderWidth: 1,
      borderColor: colors.border,
    },
    cardHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 4,
    },
    headerLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    cardTitle: {
      fontSize: 18,
      fontWeight: 'bold',
      color: colors.text,
    },
    description: {
      fontSize: 13,
      color: colors.textMuted,
      marginBottom: 8,
      lineHeight: 18,
    },
    folderButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: 'rgba(255, 255, 255, 0.05)',
      borderRadius: 8,
      padding: 8,
      marginTop: 4,
    },
    folderInfo: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      flex: 1,
    },
    folderTextContainer: {
      flex: 1,
    },
    folderLabel: {
      fontSize: 12,
      color: colors.textMuted,
    },
    folderValue: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.primary,
      marginTop: 2,
    },
    settingsSection: {
      marginTop: 16,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      paddingTop: 8,
    },
    subTitle: {
      fontSize: 13,
      fontWeight: 'bold',
      color: colors.text,
      marginTop: 8,
      marginBottom: 4,
    },
    modeContainer: {
      flexDirection: 'row',
      gap: 8,
    },
    modeButton: {
      flex: 1,
      paddingVertical: 8,
      paddingHorizontal: 10,
      backgroundColor: 'rgba(255, 255, 255, 0.05)',
      borderRadius: 4,
      alignItems: 'center',
    },
    modeButtonActive: {
      backgroundColor: colors.primary,
    },
    modeText: {
      fontSize: 12,
      color: colors.textMuted,
      fontWeight: '500',
    },
    modeTextActive: {
      color: '#ffffff',
      fontWeight: 'bold',
    },
    rowItem: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 6,
      gap: 12,
    },
    rowItemDisabled: {
      opacity: 0.45,
    },
    rowLabelGroup: {
      flex: 1,
    },
    rowLabel: {
      fontSize: 14,
      color: colors.text,
    },
    rowSubLabel: {
      fontSize: 11,
      color: colors.textMuted,
      marginTop: 2,
      lineHeight: 15,
    },
    timeInput: {
      backgroundColor: 'rgba(255, 255, 255, 0.08)',
      color: colors.text,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 6,
      fontSize: 14,
      fontWeight: 'bold',
      textAlign: 'center',
      width: 70,
    },
    chipContainer: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
      marginTop: 4,
    },
    chip: {
      paddingVertical: 6,
      paddingHorizontal: 12,
      borderRadius: 16,
      backgroundColor: 'rgba(255, 255, 255, 0.05)',
    },
    chipActive: {
      backgroundColor: 'rgba(99, 102, 241, 0.25)',
      borderColor: colors.primary,
      borderWidth: 1,
    },
    chipText: {
      fontSize: 12,
      color: colors.textMuted,
    },
    chipTextActive: {
      color: colors.primary,
      fontWeight: 'bold',
    },
    actionButtonsContainer: {
      flexDirection: 'row',
      gap: 10,
      marginTop: 16,
    },
    actionButton: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 10,
      borderRadius: 8,
      gap: 6,
    },
    syncNowButton: {
      backgroundColor: '#3b82f6',
    },
    exportAllButton: {
      backgroundColor: colors.primary,
    },
    actionButtonText: {
      color: '#ffffff',
      fontSize: 13,
      fontWeight: 'bold',
    },
    folderSectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 16,
      marginBottom: 4,
      paddingVertical: 4,
    },
    folderHeaderLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    folderHeaderTitle: {
      fontSize: 13,
      fontWeight: 'bold',
      color: colors.text,
    },
    folderInputsContainer: {
      backgroundColor: 'rgba(255, 255, 255, 0.03)',
      borderRadius: 8,
      padding: 8,
      gap: 8,
      marginTop: 4,
      marginBottom: 8,
      borderWidth: 1,
      borderColor: colors.border,
    },
    folderInputRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
    },
    folderInputLabel: {
      fontSize: 12,
      color: colors.text,
      flex: 1,
    },
    folderTextInput: {
      backgroundColor: 'rgba(255, 255, 255, 0.08)',
      color: colors.text,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 6,
      fontSize: 13,
      width: 140,
    },
    errorStatusBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: 'rgba(255, 69, 58, 0.15)',
      borderWidth: 1,
      borderColor: '#ff453a',
      borderRadius: 8,
      padding: 8,
      marginBottom: 8,
    },
    statusTextContainer: {
      flex: 1,
      marginLeft: 8,
    },
    errorStatusTitle: {
      fontSize: 13,
      fontWeight: 'bold',
      color: '#ff453a',
      marginBottom: 2,
    },
    errorStatusText: {
      fontSize: 12,
      color: colors.text,
      lineHeight: 16,
    },
    successStatusBadge: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: 'rgba(48, 209, 88, 0.12)',
      borderWidth: 1,
      borderColor: 'rgba(48, 209, 88, 0.3)',
      borderRadius: 8,
      paddingVertical: 6,
      paddingHorizontal: 10,
      marginBottom: 8,
      gap: 6,
    },
    successStatusText: {
      fontSize: 12,
      color: '#30d158',
      fontWeight: '600',
    },
    unsupportedBanner: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      backgroundColor: 'rgba(99, 102, 241, 0.1)',
      borderWidth: 1,
      borderColor: 'rgba(99, 102, 241, 0.3)',
      borderRadius: 10,
      padding: 12,
      marginTop: 6,
    },
    unsupportedTitle: {
      fontSize: 13,
      fontWeight: 'bold',
      color: colors.text,
      marginBottom: 4,
    },
    unsupportedText: {
      fontSize: 12,
      color: colors.textMuted,
      lineHeight: 18,
    },
  });
