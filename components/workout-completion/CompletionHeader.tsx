import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../../src/theme';
import { Confetti } from '../Confetti';

interface CompletionHeaderProps {
  title: string;
  durationMin: number | null;
  calories: number | null;
  avgHeartRate?: number | null;
  maxHeartRate?: number | null;
  minHeartRate?: number | null;
  t: (key: string) => string;
}

export const CompletionHeader: React.FC<CompletionHeaderProps> = React.memo(({
  title,
  durationMin,
  calories,
  avgHeartRate,
  maxHeartRate,
  minHeartRate,
  t,
}) => {
  const { colors } = useAppTheme();
  const hasHeartRate =
    (typeof avgHeartRate === 'number' && avgHeartRate > 0) ||
    (typeof maxHeartRate === 'number' && maxHeartRate > 0) ||
    (typeof minHeartRate === 'number' && minHeartRate > 0);

  return (
    <>
      <Confetti />
      <View style={styles.congratsContainer}>
        <View style={styles.iconWrapper}>
          <Ionicons name="trophy" size={64} color="#ffd700" />
        </View>
        <Text style={[styles.congratsTitle, { color: colors.text }]}>{t('ui.workout_completion.title')}</Text>
        <Text style={[styles.congratsSubtitle, { color: colors.textMuted }]}>{title}</Text>
      </View>

      <View style={styles.metaRow}>
        {durationMin !== null && (
          <View style={[styles.metaBadge, { borderColor: colors.border }]}>
            <Ionicons name="time" size={16} color={colors.primary} />
            <Text style={[styles.metaBadgeText, { color: colors.text }]}>
              {durationMin} {t('ui.common.min_unit')}
            </Text>
          </View>
        )}
        {calories !== null && calories > 0 && (
          <View style={[styles.metaBadge, { borderColor: colors.border }]}>
            <Ionicons name="flame" size={16} color="#ff5722" />
            <Text style={[styles.metaBadgeText, { color: colors.text }]}>{calories} kcal</Text>
          </View>
        )}
        {hasHeartRate && (
          <View style={[styles.metaBadge, { borderColor: colors.border }]}>
            <Ionicons name="heart" size={16} color="#ef4444" />
            <Text style={[styles.metaBadgeText, { color: colors.text }]}>
              {t('ui.heart_rate.avg_short')} {avgHeartRate ?? '-'} / {t('ui.heart_rate.max_short')} {maxHeartRate ?? '-'} / {t('ui.heart_rate.min_short')} {minHeartRate ?? '-'} {t('ui.heart_rate.bpm_unit')}
            </Text>
          </View>
        )}
      </View>
    </>
  );
});

const styles = StyleSheet.create({
  congratsContainer: {
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 24,
  },
  iconWrapper: {
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: 'rgba(255, 215, 0, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 215, 0, 0.3)',
  },
  congratsTitle: {
    fontSize: 26,
    fontWeight: '900',
    marginBottom: 4,
    letterSpacing: 1.2,
  },
  congratsSubtitle: {
    fontSize: 16,
    fontWeight: '600',
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
    marginBottom: 24,
  },
  metaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    gap: 6,
    borderWidth: 1,
  },
  metaBadgeText: {
    fontSize: 14,
    fontWeight: 'bold',
  },
});

CompletionHeader.displayName = 'CompletionHeader';
