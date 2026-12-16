import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { router } from 'expo-router';
import { useAppTheme } from '../../src/theme';
import {
  buildHomeCookingRecipesShareText,
  buildWorkoutRoutinesShareText,
} from '../../src/services/googleDrive/drivePayloadBuilder';
import {
  normalizeAdviceEntries,
  parseProposalsJson,
  summarizeProposal,
} from '../../src/services/googleDrive/driveProposalApplier';
import {
  checkDriveForProposals,
  importProposalsFromLocalFile,
  importProposalsFromText,
  uploadAppRecordsToDrive,
} from '../../src/services/googleDriveSyncService';
import { useGoogleDriveSyncStore } from '../../src/store/googleDriveSyncStore';

export type ExternalAiSyncMode = 'recipes' | 'workout_routines';

interface Props {
  visible: boolean;
  mode: ExternalAiSyncMode;
  aiUrl?: string;
  onClose: () => void;
  onApplied?: () => Promise<void> | void;
}

function sanitizeExternalUrl(url?: string): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return 'https://chatgpt.com';
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export default function ExternalAiSyncModal({
  visible,
  mode,
  aiUrl,
  onClose,
  onApplied,
}: Props) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const driveSettings = useGoogleDriveSyncStore((s) => s.settings);

  const [activeTab, setActiveTab] = useState<'share' | 'import'>('share');
  const [shareText, setShareText] = useState('');
  const [itemCount, setItemCount] = useState(0);
  const [isLoadingShare, setIsLoadingShare] = useState(false);
  const [showSharePreview, setShowSharePreview] = useState(false);
  const [copied, setCopied] = useState(false);

  const [inputText, setInputText] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

  const isRecipes = mode === 'recipes';
  const targetLabel = isRecipes ? '自炊レシピ' : 'マイ ルーティン';

  const loadShareBundle = useCallback(async () => {
    setIsLoadingShare(true);
    try {
      if (isRecipes) {
        const res = await buildHomeCookingRecipesShareText();
        setShareText(res.shareText);
        setItemCount(res.recipeCount);
      } else {
        const res = await buildWorkoutRoutinesShareText();
        setShareText(res.shareText);
        setItemCount(res.routineCount);
      }
    } catch (err: any) {
      console.warn('[ExternalAiSyncModal] Failed to build share bundle:', err);
      setShareText('');
    } finally {
      setIsLoadingShare(false);
    }
  }, [isRecipes]);

  useEffect(() => {
    if (visible) {
      setCopied(false);
      void loadShareBundle();
    }
  }, [visible, loadShareBundle]);

  const parsedPreview = useMemo(() => {
    const trimmed = inputText.trim();
    if (!trimmed) return null;
    try {
      const payload = parseProposalsJson(trimmed);
      if (!payload) return null;
      const { counts, previewSummary } = summarizeProposal(payload);
      const advices = normalizeAdviceEntries(payload);
      return {
        ok: true as const,
        payload,
        counts,
        previewSummary,
        advices,
      };
    } catch (err: any) {
      return {
        ok: false as const,
        error: err?.message || 'JSONの形式を確認してください',
      };
    }
  }, [inputText]);

  const handleOpenExternalAi = async () => {
    const url = sanitizeExternalUrl(aiUrl);
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert('URLエラー', `外部AI (${url}) を開けませんでした。`);
    }
  };

  const handleCopyShareText = async () => {
    if (!shareText) return;
    await Clipboard.setStringAsync(shareText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
    Alert.alert(
      'コピー完了',
      `${targetLabel}のデータと外部AI用プロンプトをクリップボードにコピーしました。\n外部AIのチャットにそのまま貼り付けてください。`,
      [
        { text: '閉じる', style: 'cancel' },
        { text: '外部AIを開く', onPress: handleOpenExternalAi },
      ]
    );
  };

  const handleShareAsFile = async () => {
    if (!shareText) return;
    try {
      const prefix = isRecipes ? 'trenote_recipes_ai' : 'trenote_routines_ai';
      const filePath = `${FileSystem.cacheDirectory}${prefix}.md`;
      await FileSystem.writeAsStringAsync(filePath, shareText, {
        encoding: FileSystem.EncodingType.UTF8,
      });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(filePath, {
          mimeType: 'text/markdown',
          dialogTitle: `${targetLabel}を外部AIへ共有`,
          UTI: 'net.daringfireball.markdown',
        });
      } else {
        Alert.alert('共有エラー', 'この端末ではファイル共有が利用できません。');
      }
    } catch (err: any) {
      Alert.alert('共有エラー', err?.message || 'ファイル共有に失敗しました。');
    }
  };

  const handleUploadToDrive = async () => {
    if (!driveSettings.connectedEmail) {
      onClose();
      router.push('/settings/google-drive-sync' as any);
      return;
    }
    setIsProcessing(true);
    try {
      const res = await uploadAppRecordsToDrive({
        interactive: true,
        reason: isRecipes ? 'recipes_modal_upload' : 'routines_modal_upload',
      });
      if (res.success) {
        Alert.alert('アップロード完了', `${targetLabel}を含む最新データをGoogleドライブへ共有しました。`);
      } else if (res.error) {
        Alert.alert('アップロードエラー', res.error);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handlePasteClipboard = async () => {
    const clip = await Clipboard.getStringAsync();
    if (!clip || !clip.trim()) {
      Alert.alert('クリップボードが空です', '外部AIが出力したJSONテキストを先にコピーしてください。');
      return;
    }
    setInputText(clip);
  };

  const handleApplyPastedText = async () => {
    if (!inputText.trim()) {
      Alert.alert('入力エラー', '外部AIからの提案JSONを貼り付けてください。');
      return;
    }
    setIsProcessing(true);
    try {
      const res = await importProposalsFromText(inputText, {
        forceApply: true,
        fileName: isRecipes ? 'recipes_paste.json' : 'routines_paste.json',
      });
      if (res.status === 'applied') {
        await onApplied?.();
        setInputText('');
        Alert.alert('反映完了', res.summary || '外部AIの提案をアプリへ反映しました。');
        onClose();
      } else if (res.status === 'error') {
        Alert.alert('読み込みエラー', res.error || '提案JSONの解析に失敗しました。');
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleImportJsonFile = async () => {
    setIsProcessing(true);
    try {
      const res = await importProposalsFromLocalFile({ forceApply: true });
      if (res.status === 'applied') {
        await onApplied?.();
        Alert.alert('反映完了', res.summary || 'JSONファイルの提案を反映しました。');
        onClose();
      } else if (res.status === 'error' && res.error) {
        Alert.alert('読み込みエラー', res.error);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCheckDriveProposals = async () => {
    if (!driveSettings.connectedEmail) {
      onClose();
      router.push('/settings/google-drive-sync' as any);
      return;
    }
    setIsProcessing(true);
    try {
      const res = await checkDriveForProposals({
        interactive: true,
        force: true,
        reason: isRecipes ? 'recipes_modal_check' : 'routines_modal_check',
      });
      if (res.status === 'applied') {
        await onApplied?.();
        Alert.alert('反映完了', res.summary || 'GoogleドライブのAI提案を反映しました。');
        onClose();
      } else if (res.status === 'pending_confirm') {
        Alert.alert(
          '新着AI提案を検出しました',
          `${res.summary || ''}\n\nGoogleドライブ連携画面または確認ダイアログから反映できます。`,
          [
            { text: '閉じる', style: 'cancel' },
            {
              text: '連携画面を開く',
              onPress: () => {
                onClose();
                router.push('/settings/google-drive-sync' as any);
              },
            },
          ]
        );
      } else if (res.status === 'no_update') {
        Alert.alert('新着なし', '新しい pending 状態のAI提案は見つかりませんでした。');
      } else if (res.status === 'error' && res.error) {
        Alert.alert('読み込みエラー', res.error);
      }
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.sheet}>
          {/* ヘッダー */}
          <View style={styles.header}>
            <View style={styles.headerTitleWrap}>
              <Ionicons name="sparkles-outline" size={20} color={colors.primary} />
              <Text style={styles.headerTitle}>
                {targetLabel} × 外部AI連携
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="close" size={24} color={colors.text} />
            </TouchableOpacity>
          </View>

          {/* 2タブ切替 */}
          <View style={styles.tabRow}>
            <TouchableOpacity
              style={[styles.tabBtn, activeTab === 'share' && styles.tabBtnActive]}
              onPress={() => setActiveTab('share')}
              activeOpacity={0.8}
            >
              <Text style={[styles.tabBtnText, activeTab === 'share' && styles.tabBtnTextActive]}>
                📤 外部AIへ共有
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.tabBtn, activeTab === 'import' && styles.tabBtnActive]}
              onPress={() => setActiveTab('import')}
              activeOpacity={0.8}
            >
              <Text style={[styles.tabBtnText, activeTab === 'import' && styles.tabBtnTextActive]}>
                📥 提案を読み込む
              </Text>
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.body}
            contentContainerStyle={styles.bodyContent}
            keyboardShouldPersistTaps="handled"
          >
            {activeTab === 'share' ? (
              <View style={styles.sectionStack}>
                <View style={styles.infoCard}>
                  <Text style={styles.infoTitle}>
                    登録済みの{targetLabel}を外部AIに読み込ませる
                  </Text>
                  <Text style={styles.infoDesc}>
                    現在の登録データ（{itemCount}件）と専用JSONフォーマット指示を出力します。ChatGPT / Claude / Gemini 等へそのまま渡して提案を作成できます。
                  </Text>
                </View>

                <TouchableOpacity
                  style={[styles.primaryBtn, (isLoadingShare || !shareText) && styles.disabled]}
                  onPress={handleCopyShareText}
                  disabled={isLoadingShare || !shareText}
                  activeOpacity={0.85}
                >
                  {isLoadingShare ? (
                    <ActivityIndicator size="small" color="#ffffff" />
                  ) : (
                    <>
                      <Ionicons
                        name={copied ? 'checkmark-circle-outline' : 'copy-outline'}
                        size={18}
                        color="#ffffff"
                      />
                      <Text style={styles.primaryBtnText}>
                        {copied ? 'コピーしました' : 'プロンプト＋現在データをコピー'}
                      </Text>
                    </>
                  )}
                </TouchableOpacity>

                <View style={styles.rowBtns}>
                  <TouchableOpacity
                    style={[styles.secondaryBtn, styles.rowBtn, !shareText && styles.disabled]}
                    onPress={handleShareAsFile}
                    disabled={!shareText || isLoadingShare}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="share-outline" size={17} color={colors.text} />
                    <Text style={styles.secondaryBtnText}>ファイル共有</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.secondaryBtn, styles.rowBtn]}
                    onPress={handleOpenExternalAi}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="open-outline" size={17} color={colors.text} />
                    <Text style={styles.secondaryBtnText}>外部AIを開く</Text>
                  </TouchableOpacity>
                </View>

                <TouchableOpacity
                  style={styles.driveCardBtn}
                  onPress={handleUploadToDrive}
                  disabled={isProcessing}
                  activeOpacity={0.8}
                >
                  <Ionicons name="logo-google" size={18} color={colors.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.driveCardTitle}>
                      {driveSettings.connectedEmail
                        ? 'Googleドライブへ今すぐ同期'
                        : 'Googleドライブ AI双方向同期を設定'}
                    </Text>
                    <Text style={styles.driveCardDesc}>
                      {driveSettings.connectedEmail
                        ? `連携中: ${driveSettings.connectedEmail}（フォルダ内のJSON/MDを最新化）`
                        : 'ドライブ経由でAIエージェントと自動双方向同期できます'}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.previewToggle}
                  onPress={() => setShowSharePreview((prev) => !prev)}
                >
                  <Text style={styles.previewToggleText}>
                    {showSharePreview ? '▲ 出力プレビューを閉じる' : '▼ 出力内容を確認する'}
                  </Text>
                </TouchableOpacity>

                {showSharePreview && (
                  <View style={styles.codeBox}>
                    <Text style={styles.codeText} selectable>
                      {shareText || '生成中...'}
                    </Text>
                  </View>
                )}
              </View>
            ) : (
              <View style={styles.sectionStack}>
                <View style={styles.infoCard}>
                  <Text style={styles.infoTitle}>
                    外部AIから提案されたJSONを読み込む
                  </Text>
                  <Text style={styles.infoDesc}>
                    外部AIが出力したJSON（```json コードブロック付き可）を貼り付けるか、JSONファイル / Googleドライブから読み込みます。
                  </Text>
                </View>

                <View style={styles.rowBtns}>
                  <TouchableOpacity
                    style={[styles.secondaryBtn, styles.rowBtn]}
                    onPress={handlePasteClipboard}
                    disabled={isProcessing}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="clipboard-outline" size={17} color={colors.text} />
                    <Text style={styles.secondaryBtnText}>クリップボード貼付</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.secondaryBtn, styles.rowBtn]}
                    onPress={handleImportJsonFile}
                    disabled={isProcessing}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="document-attach-outline" size={17} color={colors.text} />
                    <Text style={styles.secondaryBtnText}>JSONファイル選択</Text>
                  </TouchableOpacity>
                </View>

                <TextInput
                  style={styles.jsonInput}
                  value={inputText}
                  onChangeText={setInputText}
                  placeholder={`{\n  "${isRecipes ? 'homeCookingRecipes' : 'workoutMenus'}": [ ... ]\n}`}
                  placeholderTextColor={colors.textMuted}
                  multiline
                  textAlignVertical="top"
                  autoCapitalize="none"
                  autoCorrect={false}
                />

                {parsedPreview && (
                  <View
                    style={[
                      styles.previewBox,
                      parsedPreview.ok ? styles.previewBoxOk : styles.previewBoxErr,
                    ]}
                  >
                    {parsedPreview.ok ? (
                      <>
                        <Text style={styles.previewBoxTitle}>
                          検出内容: {parsedPreview.previewSummary}
                        </Text>
                        {isRecipes &&
                          (parsedPreview.payload.homeCookingRecipes || []).slice(0, 4).map((r, i) => (
                            <Text key={`rec-${i}`} style={styles.previewItemText}>
                              • [{r.action || 'upsert'}] {r.name} ({r.items?.length ?? 0}品目)
                            </Text>
                          ))}
                        {!isRecipes &&
                          (parsedPreview.payload.workoutMenus || []).slice(0, 4).map((m, i) => (
                            <Text key={`wk-${i}`} style={styles.previewItemText}>
                              • [{m.action || 'upsert'}] {m.title} ({m.exercises?.length ?? 0}種目)
                            </Text>
                          ))}
                        {parsedPreview.advices.length > 0 && (
                          <Text style={styles.previewAdviceText} numberOfLines={3}>
                            💬 {parsedPreview.advices[0].message}
                          </Text>
                        )}
                      </>
                    ) : (
                      <Text style={styles.previewErrorText}>
                        解析エラー: {parsedPreview.error}
                      </Text>
                    )}
                  </View>
                )}

                <TouchableOpacity
                  style={[
                    styles.primaryBtn,
                    (!parsedPreview?.ok || isProcessing) && styles.disabled,
                  ]}
                  onPress={handleApplyPastedText}
                  disabled={!parsedPreview?.ok || isProcessing}
                  activeOpacity={0.85}
                >
                  {isProcessing ? (
                    <ActivityIndicator size="small" color="#ffffff" />
                  ) : (
                    <>
                      <Ionicons name="checkmark-done-outline" size={18} color="#ffffff" />
                      <Text style={styles.primaryBtnText}>この提案をアプリに反映する</Text>
                    </>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.driveCardBtn}
                  onPress={handleCheckDriveProposals}
                  disabled={isProcessing}
                  activeOpacity={0.8}
                >
                  <Ionicons name="cloud-download-outline" size={18} color={colors.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.driveCardTitle}>
                      {driveSettings.connectedEmail
                        ? 'Googleドライブから最新提案を取得'
                        : 'Googleドライブ AI双方向同期を設定'}
                    </Text>
                    <Text style={styles.driveCardDesc}>
                      {driveSettings.connectedEmail
                        ? 'ai_agent_proposals.json の最新提案を確認して反映します'
                        : 'ドライブ上の ai_agent_proposals.json を自動読み込みできます'}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                </TouchableOpacity>
              </View>
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const createStyles = (colors: ReturnType<typeof useAppTheme>['colors']) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.6)',
      justifyContent: 'flex-end',
    },
    sheet: {
      backgroundColor: colors.card,
      borderTopLeftRadius: 16,
      borderTopRightRadius: 16,
      maxHeight: '90%',
      minHeight: '60%',
      borderTopWidth: 1,
      borderColor: colors.border,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingVertical: 14,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    headerTitleWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    headerTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.text,
    },
    closeBtn: {
      minWidth: 44,
      minHeight: 44,
      alignItems: 'center',
      justifyContent: 'center',
    },
    tabRow: {
      flexDirection: 'row',
      gap: 8,
      paddingHorizontal: 16,
      paddingTop: 12,
      paddingBottom: 4,
    },
    tabBtn: {
      flex: 1,
      minHeight: 44,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
      alignItems: 'center',
      justifyContent: 'center',
    },
    tabBtnActive: {
      borderColor: colors.primary,
      backgroundColor: `${colors.primary}1a`,
    },
    tabBtnText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textMuted,
    },
    tabBtnTextActive: {
      color: colors.primary,
      fontWeight: '700',
    },
    body: {
      flex: 1,
    },
    bodyContent: {
      padding: 16,
      paddingBottom: 32,
    },
    sectionStack: {
      gap: 12,
    },
    infoCard: {
      backgroundColor: colors.background,
      borderRadius: 12,
      padding: 12,
      borderWidth: 1,
      borderColor: colors.border,
      gap: 4,
    },
    infoTitle: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.text,
    },
    infoDesc: {
      fontSize: 12,
      color: colors.textMuted,
      lineHeight: 18,
    },
    primaryBtn: {
      minHeight: 48,
      borderRadius: 10,
      backgroundColor: colors.primary,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingHorizontal: 16,
    },
    primaryBtnText: {
      color: '#ffffff',
      fontSize: 14,
      fontWeight: '700',
    },
    rowBtns: {
      flexDirection: 'row',
      gap: 8,
    },
    rowBtn: {
      flex: 1,
    },
    secondaryBtn: {
      minHeight: 44,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingHorizontal: 12,
    },
    secondaryBtnText: {
      color: colors.text,
      fontSize: 13,
      fontWeight: '600',
    },
    driveCardBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 12,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
      minHeight: 56,
    },
    driveCardTitle: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 2,
    },
    driveCardDesc: {
      fontSize: 11,
      color: colors.textMuted,
      lineHeight: 16,
    },
    previewToggle: {
      alignSelf: 'center',
      paddingVertical: 8,
      paddingHorizontal: 12,
    },
    previewToggleText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.primary,
    },
    codeBox: {
      backgroundColor: colors.background,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 12,
      maxHeight: 220,
    },
    codeText: {
      fontSize: 11,
      color: colors.textMuted,
      lineHeight: 16,
    },
    jsonInput: {
      minHeight: 150,
      maxHeight: 220,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.background,
      color: colors.text,
      padding: 12,
      fontSize: 12,
      lineHeight: 18,
    },
    previewBox: {
      borderRadius: 10,
      borderWidth: 1,
      padding: 12,
      gap: 4,
    },
    previewBoxOk: {
      borderColor: '#10b98166',
      backgroundColor: '#10b98114',
    },
    previewBoxErr: {
      borderColor: '#ef444466',
      backgroundColor: '#ef444414',
    },
    previewBoxTitle: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 2,
    },
    previewItemText: {
      fontSize: 12,
      color: colors.text,
      lineHeight: 17,
    },
    previewAdviceText: {
      fontSize: 12,
      color: colors.textMuted,
      marginTop: 4,
      lineHeight: 17,
    },
    previewErrorText: {
      fontSize: 12,
      color: '#f87171',
      lineHeight: 17,
    },
    disabled: {
      opacity: 0.45,
    },
  });
