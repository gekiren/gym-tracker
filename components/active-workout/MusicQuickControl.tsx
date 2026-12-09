import React, { useCallback } from 'react';
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '../../src/theme';
import { useMusicSyncStore } from '../../src/store/musicSyncStore';
import { resolvePlaylistDisplayName } from '../../src/services/musicSyncService';
import { handleMusicCommandFeedback } from './musicCommandFeedback';
import { MarqueeText } from './MarqueeText';

interface MusicQuickControlProps {
  onOpenModal: () => void;
}

export const MusicQuickControl: React.FC<MusicQuickControlProps> = React.memo(
  ({ onOpenModal }) => {
    const { t } = useTranslation();
    const { colors } = useAppTheme();

    const selectedPlaylistId = useMusicSyncStore((state) => state.selectedPlaylistId);
    const selectedPlaylistName = useMusicSyncStore((state) => state.selectedPlaylistName);
    const shuffle = useMusicSyncStore((state) => state.shuffle);
    const isSendingCommand = useMusicSyncStore((state) => state.isSendingCommand);
    const nowPlaying = useMusicSyncStore((state) => state.nowPlaying);
    const handleQuickButtonPress = useMusicSyncStore((state) => state.handleQuickButtonPress);

    const hasActiveTrack = Boolean(nowPlaying?.hasTrack && nowPlaying.title);
    const displayName = resolvePlaylistDisplayName(
      selectedPlaylistId,
      selectedPlaylistName,
      t
    );

    const handleQuickPress = useCallback(async () => {
      if (isSendingCommand) return;
      const result = await handleQuickButtonPress();
      handleMusicCommandFeedback(result, t);
    }, [isSendingCommand, handleQuickButtonPress, t]);

    if (Platform.OS !== 'android') {
      return null;
    }

    const leftIconName = hasActiveTrack
      ? nowPlaying?.isPlaying
        ? 'pause'
        : 'play'
      : 'musical-notes';

    return (
      <View
        style={[
          styles.pillContainer,
          {
            backgroundColor: colors.card,
            borderColor: colors.border,
          },
        ]}
      >
        <TouchableOpacity
          onPress={handleQuickPress}
          onLongPress={onOpenModal}
          delayLongPress={350}
          disabled={isSendingCommand}
          activeOpacity={0.75}
          hitSlop={{ top: 4, bottom: 4, left: 4, right: 0 }}
          accessibilityRole="button"
          accessibilityLabel={
            hasActiveTrack
              ? t('ui.music_sync.quick_toggle_a11y')
              : t('ui.music_sync.quick_play_a11y')
          }
          style={styles.playSegment}
        >
          {isSendingCommand ? (
            <ActivityIndicator size="small" color={colors.primary} style={styles.loader} />
          ) : (
            <Ionicons name={leftIconName} size={16} color={colors.primary} />
          )}
          {hasActiveTrack ? (
            <MarqueeText
              text={nowPlaying!.title}
              style={[styles.trackLabel, { color: colors.text }]}
              containerStyle={styles.marqueeContainer}
            />
          ) : (
            <>
              <Text
                style={[styles.playlistLabel, { color: colors.text }]}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {displayName}
              </Text>
              {shuffle && (
                <Ionicons
                  name="shuffle"
                  size={14}
                  color={colors.primary}
                  style={styles.shuffleIcon}
                />
              )}
            </>
          )}
        </TouchableOpacity>

        <View style={[styles.divider, { backgroundColor: colors.border }]} />

        <TouchableOpacity
          onPress={onOpenModal}
          activeOpacity={0.75}
          hitSlop={{ top: 4, bottom: 4, left: 0, right: 6 }}
          accessibilityRole="button"
          accessibilityLabel={t('ui.music_sync.open_modal_a11y')}
          style={styles.menuSegment}
        >
          <Ionicons name="chevron-down" size={16} color={colors.textMuted} />
        </TouchableOpacity>
      </View>
    );
  }
);

const styles = StyleSheet.create({
  pillContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 40,
    borderRadius: 10,
    borderWidth: 1,
    overflow: 'hidden',
    flexShrink: 1,
  },
  playSegment: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 40,
    paddingLeft: 10,
    paddingRight: 8,
    gap: 6,
  },
  loader: {
    transform: [{ scale: 0.8 }],
  },
  playlistLabel: {
    fontSize: 13,
    fontWeight: '600',
    maxWidth: 108,
  },
  marqueeContainer: {
    maxWidth: 112,
  },
  trackLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  shuffleIcon: {
    marginLeft: 2,
  },
  divider: {
    width: 1,
    height: 22,
  },
  menuSegment: {
    width: 36,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

MusicQuickControl.displayName = 'MusicQuickControl';
