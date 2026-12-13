import { useEffect, useState, useRef, useCallback } from 'react';
import { Alert, NativeModules, UIManager } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useWorkoutStore } from '../store/workoutStore';
import { useSettingsStore } from '../store/settingsStore';
import { checkAndTriggerReviewFlow } from '../services/reviewService';
import type ViewShot from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { generateShareText, copyShareTextToClipboard } from '../services/shareService';
import { exportWorkoutToObsidian } from '../services/obsidianService';
import { awardWorkoutCompletionPoints, recordFeatureAction } from '../services/featureUnlockService';
import { recordWorkoutCompletionGamification } from '../services/gamificationService';

export function useWorkoutCompletion() {
  const { t } = useTranslation();
  const completionData = useWorkoutStore(state => state.lastWorkoutCompletion);
  const settings = useSettingsStore(state => state.settings);

  // Sharing States
  const [sharePattern, setSharePattern] = useState<'A' | 'B' | 'C'>('A');
  const [isSharing, setIsSharing] = useState(false);
  const [patternModalVisible, setPatternModalVisible] = useState(false);
  const [viewShotAvailable, setViewShotAvailable] = useState(false);
  const viewShotRef = useRef<ViewShot>(null);

  // ViewShot Availability Check
  useEffect(() => {
    try {
      const hasNativeModule = !!NativeModules.RNViewShot;
      const hasViewConfig =
        !!(UIManager.hasViewManagerConfig && UIManager.hasViewManagerConfig('RNViewShot')) ||
        !!(
          UIManager.getViewManagerConfig &&
          (UIManager.getViewManagerConfig('RNViewShot') || (UIManager as any).getViewManagerConfig('RNViewShotView'))
        );
      setViewShotAvailable(hasNativeModule || hasViewConfig);
    } catch (e) {
      setViewShotAvailable(false);
    }
  }, []);

  // Completion Data check & Obsidian export & Point award
  useEffect(() => {
    if (!completionData) {
      router.replace('/(tabs)/history');
    } else if (completionData.workout && completionData.workout.id) {
      exportWorkoutToObsidian(completionData.workout.id).catch(err => {
        console.warn('Obsidian export failed in background:', err);
      });
      // ワークアウト完了ポイント (+2P) および 初回/デイリーポイント付与
      const { isFirstToday } = recordFeatureAction('workout');
      if (isFirstToday) {
        awardWorkoutCompletionPoints();
      }
      // 経験値(XP)・メダル・クラス昇格判定
      const hasPRUpdate = Boolean(
        completionData.achievements?.is1RMUpdated || completionData.achievements?.isVolumeUpdated
      );
      recordWorkoutCompletionGamification(completionData.workout.id, hasPRUpdate).catch((err) => {
        console.warn('Gamification workout completion update failed:', err);
      });
    }
  }, [completionData]);

  // Done Handler
  const handleDone = useCallback(() => {
    router.replace('/(tabs)/history');
    setTimeout(() => {
      checkAndTriggerReviewFlow();
    }, 1000);
  }, []);

  // Share Button Press
  const handleShareButtonPress = useCallback(() => {
    if (!viewShotAvailable) {
      Alert.alert(
        'アプリの再ビルドが必要です',
        '画像生成用のネイティブモジュールが含まれていません。プレビュー版または本番用アプリ（EAS Build）を再起動・再ビルドしてからお試しください。',
        [{ text: 'OK' }]
      );
      return;
    }
    setPatternModalVisible(true);
  }, [viewShotAvailable]);

  // Share Handler
  const handleShare = useCallback(
    async (pattern: 'A' | 'B' | 'C') => {
      if (!completionData) return;
      setSharePattern(pattern);
      setPatternModalVisible(false);
      setIsSharing(true);

      setTimeout(async () => {
        try {
          if (viewShotRef.current && typeof viewShotRef.current.capture === 'function') {
            const uri = await viewShotRef.current.capture();

            const shareText = generateShareText(completionData.workout, settings);
            await copyShareTextToClipboard(shareText);

            const isAvailable = await Sharing.isAvailableAsync();
            if (isAvailable) {
              await Sharing.shareAsync(uri, {
                mimeType: 'image/png',
                dialogTitle: 'ワークアウト記録をシェア',
                UTI: 'public.png',
              });
            } else {
              Alert.alert('共有エラー', 'このデバイスでは共有機能が利用できません。');
            }
          } else {
            Alert.alert('生成エラー', '画像生成コンポーネントが準備できていません。');
          }
        } catch (err) {
          console.error('Share capture failed', err);
          Alert.alert('エラー', '画像の生成中にエラーが発生しました。');
        } finally {
          setIsSharing(false);
        }
      }, 400);
    },
    [completionData, settings]
  );

  return {
    t,
    completionData,
    settings,
    sharePattern,
    isSharing,
    patternModalVisible,
    setPatternModalVisible,
    viewShotAvailable,
    viewShotRef,
    handleDone,
    handleShareButtonPress,
    handleShare,
  };
}
