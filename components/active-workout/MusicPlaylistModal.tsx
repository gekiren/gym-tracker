import React, { useCallback, useEffect } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '../../src/theme';
import { useMusicSyncStore } from '../../src/store/musicSyncStore';
import {
  SyncedPlaylistItem,
  resolvePlaylistDisplayName,
} from '../../src/services/musicSyncService';
import {
  MusicRemoteCommand,
  isMusicBridgeAvailable,
  isMusicPlayerInstalled,
} from '../../modules/music-player-bridge';
import { handleMusicCommandFeedback } from './musicCommandFeedback';

interface MusicPlaylistModalProps {
  visible: boolean;
  onClose: () => void;
}

export const MusicPlaylistModal: React.FC<MusicPlaylistModalProps> = ({
  visible,
  onClose,
}) => {
  const { t } = useTranslation();
  const { colors } = useAppTheme();

  const playlists = useMusicSyncStore((state) => state.playlists);
  const selectedPlaylistId = useMusicSyncStore((state) => state.selectedPlaylistId);
  const selectedPlaylistName = useMusicSyncStore((state) => state.selectedPlaylistName);
  const shuffle = useMusicSyncStore((state) => state.shuffle);
  const lastSyncedAt = useMusicSyncStore((state) => state.lastSyncedAt);
  const isSyncing = useMusicSyncStore((state) => state.isSyncing);
  const isSendingCommand = useMusicSyncStore((state) => state.isSendingCommand);
  const lastSyncReason = useMusicSyncStore((state) => state.lastSyncReason);
  const nowPlaying = useMusicSyncStore((state) => state.nowPlaying);

  const syncPlaylists = useMusicSyncStore((state) => state.syncPlaylists);
  const playPlaylist = useMusicSyncStore((state) => state.playPlaylist);
  const toggleShuffle = useMusicSyncStore((state) => state.toggleShuffle);
  const playSelectedPlaylist = useMusicSyncStore((state) => state.playSelectedPlaylist);
  const sendControlCommand = useMusicSyncStore((state) => state.sendControlCommand);
  const refreshPlaybackState = useMusicSyncStore((state) => state.refreshPlaybackState);
  const handleQuickButtonPress = useMusicSyncStore((state) => state.handleQuickButtonPress);

  const bridgeAvailable = visible ? isMusicBridgeAvailable() : true;
  const playerInstalled = visible && bridgeAvailable ? isMusicPlayerInstalled() : true;
  const hasActiveTrack = Boolean(nowPlaying?.hasTrack && nowPlaying.title);

  useEffect(() => {
    if (visible) {
      syncPlaylists(false).catch(() => {});
      refreshPlaybackState().catch(() => {});
    }
  }, [visible, syncPlaylists, refreshPlaybackState]);

  const handleControlPress = useCallback(
    async (command: Exclude<MusicRemoteCommand, 'play_playlist'>) => {
      if (isSendingCommand) return;
      const result = await sendControlCommand(command);
      handleMusicCommandFeedback(result, t);
    },
    [isSendingCommand, sendControlCommand, t]
  );

  const handleNowPlayingPress = useCallback(async () => {
    if (isSendingCommand) return;
    const result = await handleQuickButtonPress();
    handleMusicCommandFeedback(result, t);
  }, [isSendingCommand, handleQuickButtonPress, t]);

  const handlePlayPlaylist = useCallback(
    async (item: SyncedPlaylistItem) => {
      if (isSendingCommand) return;
      const result = await playPlaylist(item);
      const ok = handleMusicCommandFeedback(result, t);
      if (ok) {
        onClose();
      }
    },
    [isSendingCommand, playPlaylist, t, onClose]
  );

  const handlePlaySelected = useCallback(async () => {
    if (isSendingCommand) return;
    const result = await playSelectedPlaylist();
    const ok = handleMusicCommandFeedback(result, t);
    if (ok) {
      onClose();
    }
  }, [isSendingCommand, playSelectedPlaylist, t, onClose]);

  const handleOpenMusicApp = useCallback(
    async (playlistId?: string) => {
      const url = playlistId
        ? `antigravitymusic://playlists?id=${encodeURIComponent(playlistId)}`
        : 'antigravitymusic://playlists';
      try {
        await Linking.openURL(url);
      } catch {
        Alert.alert(
          t('ui.music_sync.alert_deeplink_error_title'),
          t('ui.music_sync.alert_deeplink_error_body')
        );
      }
    },
    [t]
  );

  const selectedDisplayName = resolvePlaylistDisplayName(
    selectedPlaylistId,
    selectedPlaylistName,
    t
  );

  const formattedSyncTime = (() => {
    if (!lastSyncedAt) return null;
    const d = new Date(lastSyncedAt);
    if (isNaN(d.getTime())) return null;
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  })();

  const getPlaylistIcon = (type: SyncedPlaylistItem['type']) => {
    if (type === 'builtin') return 'sparkles-outline' as const;
    if (type === 'folder') return 'folder-outline' as const;
    return 'list-outline' as const;
  };

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable
          style={[
            styles.modalCard,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          {/* ヘッダー */}
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <View style={styles.headerTitleRow}>
              <Ionicons name="musical-notes" size={20} color={colors.primary} />
              <Text style={[styles.title, { color: colors.text }]}>
                {t('ui.music_sync.modal_title')}
              </Text>
            </View>
            <View style={styles.headerActions}>
              <TouchableOpacity
                onPress={() => syncPlaylists(true)}
                disabled={isSyncing}
                style={styles.headerIconBtn}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 4 }}
                accessibilityLabel={t('ui.music_sync.refresh_a11y')}
              >
                {isSyncing ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <Ionicons name="refresh" size={20} color={colors.primary} />
                )}
              </TouchableOpacity>
              <TouchableOpacity
                onPress={onClose}
                style={styles.headerIconBtn}
                hitSlop={{ top: 8, bottom: 8, left: 4, right: 8 }}
                accessibilityLabel={t('ui.music_sync.close_a11y')}
              >
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
          </View>

          <ScrollView
            style={styles.body}
            contentContainerStyle={styles.bodyContent}
            showsVerticalScrollIndicator={false}
          >
            {/* ネイティブ未対応 / 音楽プレイヤー未インストール案内 */}
            {!bridgeAvailable && (
              <View
                style={[
                  styles.warningBanner,
                  { backgroundColor: colors.background, borderColor: colors.border },
                ]}
              >
                <Ionicons name="information-circle-outline" size={18} color={colors.primary} />
                <Text style={[styles.warningText, { color: colors.textMuted }]}>
                  {t('ui.music_sync.unavailable_banner')}
                </Text>
              </View>
            )}
            {bridgeAvailable && !playerInstalled && (
              <View
                style={[
                  styles.warningBanner,
                  { backgroundColor: colors.background, borderColor: colors.danger },
                ]}
              >
                <Ionicons name="alert-circle-outline" size={18} color={colors.danger} />
                <Text style={[styles.warningText, { color: colors.danger }]}>
                  {t('ui.music_sync.not_installed_banner')}
                </Text>
              </View>
            )}

            {/* クイック操作バー */}
            <View
              style={[
                styles.sectionCard,
                { backgroundColor: colors.background, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>
                {t('ui.music_sync.controls_label')}
              </Text>
              <TouchableOpacity
                onPress={handleNowPlayingPress}
                disabled={isSendingCommand}
                activeOpacity={0.75}
                accessibilityRole="button"
                accessibilityLabel={
                  hasActiveTrack
                    ? t('ui.music_sync.quick_toggle_a11y')
                    : t('ui.music_sync.quick_play_a11y')
                }
                style={[
                  styles.nowPlayingBox,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <View style={styles.nowPlayingTextCol}>
                  {hasActiveTrack ? (
                    <>
                      <View style={styles.nowPlayingBadgeRow}>
                        <View
                          style={[
                            styles.statusBadge,
                            {
                              backgroundColor: nowPlaying?.isPlaying
                                ? 'rgba(76, 217, 100, 0.16)'
                                : 'rgba(136, 136, 136, 0.16)',
                            },
                          ]}
                        >
                          <Ionicons
                            name={nowPlaying?.isPlaying ? 'musical-note' : 'pause-circle-outline'}
                            size={12}
                            color={nowPlaying?.isPlaying ? colors.success : colors.textMuted}
                          />
                          <Text
                            style={[
                              styles.statusBadgeText,
                              { color: nowPlaying?.isPlaying ? colors.success : colors.textMuted },
                            ]}
                          >
                            {nowPlaying?.isPlaying
                              ? t('ui.music_sync.now_playing_label')
                              : t('ui.music_sync.paused_label')}
                          </Text>
                        </View>
                      </View>
                      <Text style={[styles.nowPlayingTitle, { color: colors.text }]} numberOfLines={1}>
                        {nowPlaying!.title}
                      </Text>
                      {Boolean(nowPlaying?.artist) && (
                        <Text
                          style={[styles.nowPlayingArtist, { color: colors.textMuted }]}
                          numberOfLines={1}
                        >
                          {nowPlaying!.artist}
                        </Text>
                      )}
                    </>
                  ) : (
                    <View style={styles.noTrackRow}>
                      <Ionicons name="disc-outline" size={16} color={colors.textMuted} />
                      <Text
                        style={[styles.noTrackText, { color: colors.textMuted }]}
                        numberOfLines={1}
                      >
                        {t('ui.music_sync.no_track_playing')}
                      </Text>
                    </View>
                  )}
                </View>
                <Ionicons
                  name={
                    hasActiveTrack && nowPlaying?.isPlaying
                      ? 'pause-circle-outline'
                      : 'play-circle-outline'
                  }
                  size={24}
                  color={colors.primary}
                />
              </TouchableOpacity>
              <View style={styles.controlsRow}>
                <TouchableOpacity
                  onPress={() => handleControlPress('previous')}
                  disabled={isSendingCommand}
                  activeOpacity={0.75}
                  style={[
                    styles.controlBtn,
                    { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                >
                  <Ionicons name="play-skip-back" size={18} color={colors.text} />
                  <Text style={[styles.controlBtnText, { color: colors.text }]} numberOfLines={1}>
                    {t('ui.music_sync.prev')}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => handleControlPress('toggle')}
                  disabled={isSendingCommand}
                  activeOpacity={0.75}
                  style={[
                    styles.controlBtn,
                    styles.controlBtnPrimary,
                    { backgroundColor: colors.card, borderColor: colors.primary },
                  ]}
                >
                  <View style={styles.playPauseIcons}>
                    <Ionicons name="play" size={16} color={colors.primary} />
                    <Ionicons name="pause" size={16} color={colors.primary} />
                  </View>
                  <Text
                    style={[styles.controlBtnText, { color: colors.primary }]}
                    numberOfLines={1}
                  >
                    {t('ui.music_sync.play_pause')}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => handleControlPress('next')}
                  disabled={isSendingCommand}
                  activeOpacity={0.75}
                  style={[
                    styles.controlBtn,
                    { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                >
                  <Ionicons name="play-skip-forward" size={18} color={colors.text} />
                  <Text style={[styles.controlBtnText, { color: colors.text }]} numberOfLines={1}>
                    {t('ui.music_sync.next')}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* シャッフル設定行 */}
            <View
              style={[
                styles.shuffleRow,
                { backgroundColor: colors.background, borderColor: colors.border },
              ]}
            >
              <View style={styles.shuffleTextCol}>
                <View style={styles.shuffleTitleRow}>
                  <Ionicons name="shuffle" size={16} color={colors.primary} />
                  <Text style={[styles.shuffleTitle, { color: colors.text }]}>
                    {t('ui.music_sync.shuffle_label')}
                  </Text>
                </View>
                <Text style={[styles.shuffleDesc, { color: colors.textMuted }]}>
                  {t('ui.music_sync.shuffle_desc')}
                </Text>
              </View>
              <Switch
                value={shuffle}
                onValueChange={() => toggleShuffle()}
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor="#ffffff"
              />
            </View>

            {/* プレイリスト一覧 */}
            <View style={styles.listSection}>
              <View style={styles.listHeaderRow}>
                <View style={styles.listHeaderLeft}>
                  <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>
                    {t('ui.music_sync.playlists_section')}
                  </Text>
                  {isSyncing ? (
                    <Text style={[styles.syncStatusText, { color: colors.primary }]}>
                      {t('ui.music_sync.syncing')}
                    </Text>
                  ) : formattedSyncTime ? (
                    <Text style={[styles.syncStatusText, { color: colors.textMuted }]}>
                      {t('ui.music_sync.last_synced_at', { time: formattedSyncTime })}
                    </Text>
                  ) : null}
                </View>
                <TouchableOpacity
                  onPress={() => handleOpenMusicApp()}
                  activeOpacity={0.75}
                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 4 }}
                  accessibilityRole="button"
                  style={[
                    styles.openAppBtn,
                    { backgroundColor: colors.background, borderColor: colors.border },
                  ]}
                >
                  <Ionicons name="open-outline" size={14} color={colors.primary} />
                  <Text style={[styles.openAppBtnText, { color: colors.primary }]} numberOfLines={1}>
                    {t('ui.music_sync.open_music_app')}
                  </Text>
                </TouchableOpacity>
              </View>

              {playlists.map((item) => {
                const isSelected = item.id === selectedPlaylistId;
                const displayLabel = resolvePlaylistDisplayName(item.id, item.name, t);
                const countLabel =
                  item.trackCount > 0
                    ? t('ui.music_sync.track_count', { count: item.trackCount })
                    : t('ui.music_sync.track_count_unknown');

                return (
                  <View
                    key={item.id}
                    style={[
                      styles.playlistItem,
                      {
                        backgroundColor: colors.background,
                        borderColor: isSelected ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <TouchableOpacity
                      onPress={() => handlePlayPlaylist(item)}
                      disabled={isSendingCommand}
                      activeOpacity={0.75}
                      accessibilityRole="button"
                      accessibilityLabel={t('ui.music_sync.play_selected_btn', {
                        name: displayLabel,
                      })}
                      style={styles.playlistSelectTouchable}
                    >
                      <View style={styles.playlistItemLeft}>
                        <Ionicons
                          name={getPlaylistIcon(item.type)}
                          size={18}
                          color={isSelected ? colors.primary : colors.textMuted}
                        />
                        <Text
                          style={[
                            styles.playlistItemName,
                            { color: colors.text },
                          ]}
                          numberOfLines={1}
                        >
                          {displayLabel}
                        </Text>
                      </View>
                      <View style={styles.playlistItemRight}>
                        <Text style={[styles.trackCountText, { color: colors.textMuted }]}>
                          {countLabel}
                        </Text>
                        {isSelected && (
                          <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
                        )}
                      </View>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => handleOpenMusicApp(item.id)}
                      activeOpacity={0.75}
                      hitSlop={{ top: 6, bottom: 6, left: 4, right: 6 }}
                      accessibilityRole="button"
                      accessibilityLabel={t('ui.music_sync.open_playlist_in_app_a11y', {
                        name: displayLabel,
                      })}
                      style={[styles.openPlaylistIconBtn, { borderColor: colors.border }]}
                    >
                      <Ionicons name="open-outline" size={16} color={colors.textMuted} />
                    </TouchableOpacity>
                  </View>
                );
              })}

              {lastSyncReason === 'not_signed_in' && (
                <Text style={[styles.hintText, { color: colors.textMuted }]}>
                  {t('ui.music_sync.not_signed_in_hint')}
                </Text>
              )}
              {(lastSyncReason === 'network' ||
                lastSyncReason === 'server' ||
                lastSyncReason === 'auth') && (
                <Text style={[styles.hintText, { color: colors.textMuted }]}>
                  {t('ui.music_sync.sync_error_hint')}
                </Text>
              )}
            </View>
          </ScrollView>

          {/* メインCTAボタン */}
          <View style={[styles.footer, { borderTopColor: colors.border }]}>
            <TouchableOpacity
              onPress={handlePlaySelected}
              disabled={isSendingCommand}
              activeOpacity={0.8}
              style={[
                styles.primaryCta,
                {
                  backgroundColor: colors.primary,
                  opacity: isSendingCommand ? 0.65 : 1,
                },
              ]}
            >
              {isSendingCommand ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <Ionicons name="play" size={18} color="#ffffff" />
              )}
              <Text style={styles.primaryCtaText} numberOfLines={1}>
                {t('ui.music_sync.play_selected_btn', { name: selectedDisplayName })}
              </Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '86%',
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  headerIconBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
  },
  body: {
    width: '100%',
  },
  bodyContent: {
    padding: 16,
    gap: 12,
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  warningText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 18,
  },
  sectionCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  nowPlayingBox: {
    minHeight: 48,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  nowPlayingTextCol: {
    flex: 1,
    gap: 4,
  },
  nowPlayingBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  nowPlayingTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  nowPlayingArtist: {
    fontSize: 12,
  },
  noTrackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  noTrackText: {
    fontSize: 12,
    flex: 1,
  },
  controlsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  controlBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    paddingVertical: 6,
    gap: 4,
  },
  controlBtnPrimary: {
    flex: 1.25,
  },
  playPauseIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  controlBtnText: {
    fontSize: 11,
    fontWeight: '600',
  },
  shuffleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 12,
  },
  shuffleTextCol: {
    flex: 1,
    gap: 2,
  },
  shuffleTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  shuffleTitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  shuffleDesc: {
    fontSize: 12,
  },
  listSection: {
    gap: 8,
  },
  listHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  listHeaderLeft: {
    flex: 1,
    gap: 2,
  },
  openAppBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 32,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  openAppBtnText: {
    fontSize: 12,
    fontWeight: '600',
  },
  syncStatusText: {
    fontSize: 11,
    fontWeight: '500',
  },
  playlistItem: {
    minHeight: 48,
    borderRadius: 10,
    borderWidth: 1,
    paddingLeft: 12,
    paddingRight: 8,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  playlistSelectTouchable: {
    flex: 1,
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  openPlaylistIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playlistItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  playlistItemName: {
    fontSize: 15,
    fontWeight: '600',
    flex: 1,
  },
  playlistItemRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  trackCountText: {
    fontSize: 12,
  },
  hintText: {
    fontSize: 12,
    lineHeight: 18,
    marginTop: 4,
  },
  footer: {
    padding: 16,
    borderTopWidth: 1,
  },
  primaryCta: {
    minHeight: 48,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  primaryCtaText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
    flexShrink: 1,
  },
});
