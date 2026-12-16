import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '../../src/theme';
import { translateExercise } from '../../src/i18n';
import { formatVolume } from '../../src/utils/workoutStats';
import { useGamificationStore } from '../../src/store/gamificationStore';
import {
  getFeatureClassProgress,
  getOverallClassProgress,
  MEDAL_RARITY_REWARDS,
  TIER_VISUAL_META,
} from '../../src/constants/gamificationConstants';

interface AchievementsSectionProps {
  workoutId?: number;
  achievements: {
    streakDays: number;
    streakWeeks: number;
    weeklyWorkoutCount: number;
    is1RMUpdated: boolean;
    updated1RMs: { name: string; oldVal: number; newVal: number }[];
    isVolumeUpdated: boolean;
    updatedVolumes: { name: string; oldVal: number; newVal: number }[];
  };
  settings: {
    weightUnit: string;
  };
  t: (key: string, options?: any) => string;
}

export const AchievementsSection: React.FC<AchievementsSectionProps> = ({
  workoutId,
  achievements,
  settings,
  t,
}) => {
  const { colors } = useAppTheme();
  const { i18n } = useTranslation();
  const isEn = i18n.language?.startsWith('en');
  const lastWorkoutGamification = useGamificationStore(
    (state) => state.lastWorkoutGamification
  );
  const totalXp = useGamificationStore((state) => state.totalXp);
  const workoutXp = useGamificationStore((state) => state.featureXp.workout ?? 0);
  const workoutGamification =
    lastWorkoutGamification && (!workoutId || lastWorkoutGamification.workoutId === workoutId)
      ? lastWorkoutGamification
      : null;

  return (
    <View style={styles.section}>
      <Text style={[styles.sectionTitle, { color: colors.primary }]}>{t('ui.workout_completion.subtitle')}</Text>
      
      <View style={styles.achievementGrid}>
        {/* P-Points Earned Card removed as per user request */}

        {/* Weekly Workout Count Card */}
        <View style={[styles.achievementCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={[styles.cardIconCircle, { backgroundColor: 'rgba(255, 87, 34, 0.15)' }]}>
            <Ionicons name="flame" size={24} color="#ff5722" />
          </View>
          <Text style={[styles.cardValue, { color: colors.text }]}>
            {t('ui.workout_completion.weekly_workout_count', { count: achievements.weeklyWorkoutCount })}
          </Text>
        </View>

        {/* Streak Weeks Card */}
        <View style={[styles.achievementCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={[styles.cardIconCircle, { backgroundColor: 'rgba(79, 172, 254, 0.15)' }]}>
            <Ionicons name="calendar" size={24} color={colors.primary} />
          </View>
          <Text style={[styles.cardValue, { color: colors.text }]}>
            {t('ui.workout_completion.streak_weeks', { count: achievements.streakWeeks })}
          </Text>
        </View>
      </View>

      {/* XP & Class Progress Card */}
      {workoutGamification && (() => {
        const overallProgress = getOverallClassProgress(totalXp);
        const workoutProgress = getFeatureClassProgress(workoutXp, 'workout');
        const overallTier = TIER_VISUAL_META[overallProgress.current.tier];
        const workoutTier = TIER_VISUAL_META[workoutProgress.current.tier];
        const classTracks = [
          {
            key: 'overall',
            label: isEn ? 'Overall' : '総合',
            progress: overallProgress,
            tier: overallTier,
          },
          {
            key: 'workout',
            label: isEn ? 'Workout' : '筋トレ',
            progress: workoutProgress,
            tier: workoutTier,
          },
        ];

        return (
          <View
            style={[
              styles.gamificationCard,
              { backgroundColor: colors.card, borderColor: overallTier.borderColor },
            ]}
          >
            <View style={styles.gamificationHeader}>
              <View style={styles.gamificationTitleRow}>
                <Ionicons
                  name={overallTier.icon as keyof typeof Ionicons.glyphMap}
                  size={18}
                  color={overallTier.color}
                  style={{ marginRight: 6 }}
                />
                <Text style={[styles.gamificationTitle, { color: colors.text }]}>
                  {isEn ? 'Experience & Class' : '獲得経験値 ＆ クラス進捗'}
                </Text>
              </View>
              <View style={styles.xpEarnedPill}>
                <Text style={styles.xpEarnedText}>+{workoutGamification.xpEarned} XP</Text>
              </View>
            </View>

            <View style={styles.classProgressList}>
              {classTracks.map((track) => {
                const { progress, tier } = track;
                const isMax = progress.isMax || !progress.next;
                const currentName = isEn ? progress.current.nameEn : progress.current.nameJa;
                const nextName =
                  !isMax && progress.next
                    ? isEn
                      ? progress.next.nameEn
                      : progress.next.nameJa
                    : '';
                const xpText =
                  isMax || !progress.next
                    ? `${progress.currentXp.toLocaleString()} XP (MAX)`
                    : `${progress.currentXp.toLocaleString()} / ${progress.next.minXp.toLocaleString()} XP`;
                const nextText = isMax
                  ? t('ui.gamification.max_rank_short') || (isEn ? 'MAX Rank' : '最高ランク')
                  : isEn
                    ? `Next: ${nextName} (${progress.remainingXp.toLocaleString()} XP left)`
                    : `次: ${nextName}（あと ${progress.remainingXp.toLocaleString()} XP）`;
                const fillWidthPercent = Math.min(
                  100,
                  Math.max(0, Math.round(progress.progressRatio * 100))
                );

                return (
                  <View key={track.key} style={styles.classProgressItem}>
                    <View style={styles.classProgressHeader}>
                      <View
                        style={[
                          styles.classChip,
                          { backgroundColor: tier.bgColor, borderColor: tier.borderColor },
                        ]}
                      >
                        <Text style={[styles.classChipText, { color: tier.color }]} numberOfLines={1}>
                          {track.label}: {currentName}
                        </Text>
                      </View>
                      <Text style={[styles.classXpText, { color: colors.textMuted }]} numberOfLines={1}>
                        {xpText}
                      </Text>
                    </View>

                    <View style={styles.progressTrack}>
                      <View
                        testID={`class-progress-fill-${track.key}`}
                        style={[
                          styles.progressFill,
                          {
                            width: `${fillWidthPercent}%`,
                            backgroundColor: tier.color,
                          },
                        ]}
                      />
                    </View>

                    <Text style={[styles.classNextText, { color: colors.textMuted }]} numberOfLines={1}>
                      {nextText}
                    </Text>
                  </View>
                );
              })}
            </View>

            {workoutGamification.newlyUnlockedMedals.length > 0 && (
              <View style={styles.unlockedMedalsWrap}>
                {workoutGamification.newlyUnlockedMedals.map((medal) => {
                  const rarity = MEDAL_RARITY_REWARDS[medal.rarity];
                  return (
                    <View
                      key={medal.id}
                      style={[
                        styles.medalChip,
                        { backgroundColor: rarity.bgColor, borderColor: rarity.color },
                      ]}
                    >
                      <Ionicons
                        name={medal.icon as keyof typeof Ionicons.glyphMap}
                        size={13}
                        color={rarity.color}
                        style={{ marginRight: 4 }}
                      />
                      <Text style={[styles.medalChipText, { color: rarity.color }]}>
                        {isEn ? medal.titleEn : medal.titleJa}
                      </Text>
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        );
      })()}

      {/* 1RM Record Card */}
      {achievements.is1RMUpdated && (
        <View style={[styles.achievementCardLong, { backgroundColor: colors.card, borderColor: '#ffd700', borderWidth: 1 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
            <Ionicons name="star" size={20} color="#ffd700" style={{ marginRight: 8 }} />
            <Text style={[styles.longCardHeader, { color: '#ffd700' }]}>
              {t('ui.workout_completion.rm_updated')}
            </Text>
          </View>
          {achievements.updated1RMs.map((item, idx) => (
            <View key={idx} style={styles.recordDetailRow}>
              <Text style={[styles.recordDetailName, { color: colors.text }]}>{translateExercise(item.name)}</Text>
              <Text style={[styles.recordDetailValue, { color: colors.textMuted }]}>
                {item.oldVal}{settings.weightUnit} → <Text style={{ color: '#ffd700', fontWeight: 'bold' }}>{item.newVal}{settings.weightUnit}</Text>
              </Text>
            </View>
          ))}
        </View>
      )}

      {/* Volume Record Card */}
      {achievements.isVolumeUpdated && (
        <View style={[styles.achievementCardLong, { backgroundColor: colors.card, borderColor: colors.success, borderWidth: 1 }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 8 }}>
            <Ionicons name="trending-up" size={20} color={colors.success} style={{ marginRight: 8 }} />
            <Text style={[styles.longCardHeader, { color: colors.success }]}>
              {t('ui.workout_completion.volume_updated')}
            </Text>
          </View>
          {achievements.updatedVolumes.map((item, idx) => (
            <View key={idx} style={styles.recordDetailRow}>
              <Text style={[styles.recordDetailName, { color: colors.text }]}>{translateExercise(item.name)}</Text>
              <Text style={[styles.recordDetailValue, { color: colors.textMuted }]}>
                {formatVolume(item.oldVal)}{settings.weightUnit} → <Text style={{ color: colors.success, fontWeight: 'bold' }}>{formatVolume(item.newVal)}{settings.weightUnit}</Text>
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  section: {
    marginBottom: 32,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 16,
    letterSpacing: 0.5,
  },
  achievementGrid: {
    flexDirection: 'row',
    gap: 16,
    marginBottom: 16,
  },
  achievementCard: {
    flex: 1,
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    borderWidth: 1,
  },
  cardIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  cardValue: {
    fontSize: 15,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  achievementCardLong: {
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
  },
  longCardHeader: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  recordDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 0.5,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  recordDetailName: {
    fontSize: 14,
    fontWeight: '500',
    flex: 1.2,
  },
  recordDetailValue: {
    fontSize: 14,
    flex: 1,
    textAlign: 'right',
  },
  gamificationCard: {
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    gap: 12,
  },
  gamificationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  gamificationTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  gamificationTitle: {
    fontSize: 14,
    fontWeight: 'bold',
  },
  xpEarnedPill: {
    backgroundColor: 'rgba(79, 172, 254, 0.18)',
    borderColor: 'rgba(79, 172, 254, 0.45)',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  xpEarnedText: {
    color: '#4facfe',
    fontSize: 13,
    fontWeight: 'bold',
  },
  classProgressList: {
    gap: 12,
  },
  classProgressItem: {
    gap: 6,
  },
  classProgressHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  classChip: {
    flexShrink: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  classChipText: {
    fontSize: 12,
    fontWeight: 'bold',
  },
  classXpText: {
    flexShrink: 0,
    fontSize: 12,
    fontWeight: '600',
  },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
  },
  classNextText: {
    fontSize: 11,
    fontWeight: '500',
  },
  unlockedMedalsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  medalChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  medalChipText: {
    fontSize: 11,
    fontWeight: 'bold',
  },
});
