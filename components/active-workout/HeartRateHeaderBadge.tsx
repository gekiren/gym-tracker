import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '../../src/theme';
import { useHeartRateStore } from '../../src/store/heartRateStore';

interface HeartRateHeaderBadgeProps {
  onPress: () => void;
}

const HEART_RATE_ACTIVE_COLOR = '#ef4444';

export const HeartRateHeaderBadge: React.FC<HeartRateHeaderBadgeProps> = React.memo(({ onPress }) => {
  const { t } = useTranslation();
  const { colors } = useAppTheme();

  const status = useHeartRateStore((state) => state.status);
  const currentBpm = useHeartRateStore((state) => state.currentBpm);
  const sensorContact = useHeartRateStore((state) => state.sensorContact);

  const isConnected = status === 'connected';
  const isBusy = status === 'connecting' || status === 'reconnecting' || status === 'scanning';
  const isError = status === 'error';

  const displayBpm =
    isConnected
      ? sensorContact === false || currentBpm === null
        ? '--'
        : String(currentBpm)
      : null;

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.75}
      hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
      accessibilityRole="button"
      accessibilityLabel={t('ui.heart_rate.modal_title')}
      style={[
        styles.badge,
        {
          backgroundColor: isConnected ? 'rgba(239, 68, 68, 0.14)' : colors.card,
          borderColor: isConnected
            ? 'rgba(239, 68, 68, 0.4)'
            : isError
              ? colors.danger
              : colors.border,
        },
      ]}
    >
      {isBusy ? (
        <ActivityIndicator size="small" color={colors.primary} style={styles.spinner} />
      ) : (
        <Ionicons
          name={isConnected ? 'heart' : 'heart-outline'}
          size={16}
          color={
            isConnected
              ? HEART_RATE_ACTIVE_COLOR
              : isError
                ? colors.danger
                : colors.textMuted
          }
        />
      )}
      {displayBpm !== null ? (
        <Text
          style={[
            styles.bpmText,
            { color: isConnected ? colors.text : colors.textMuted },
          ]}
          numberOfLines={1}
        >
          {displayBpm}
        </Text>
      ) : (
        <View style={styles.dotSpacer} />
      )}
    </TouchableOpacity>
  );
});

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    flexGrow: 0,
    flexShrink: 0,
    minHeight: 32,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 16,
    borderWidth: 1,
    gap: 4,
  },
  spinner: {
    transform: [{ scale: 0.75 }],
  },
  bpmText: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  dotSpacer: {
    width: 0,
  },
});

HeartRateHeaderBadge.displayName = 'HeartRateHeaderBadge';
