import React from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useAppTheme } from '../../src/theme';
import { useHeartRateStore } from '../../src/store/heartRateStore';

interface HeartRateDeviceModalProps {
  visible: boolean;
  onClose: () => void;
}

const HEART_RATE_ACTIVE_COLOR = '#ef4444';

export const HeartRateDeviceModal: React.FC<HeartRateDeviceModalProps> = ({
  visible,
  onClose,
}) => {
  const { t } = useTranslation();
  const { colors } = useAppTheme();

  const status = useHeartRateStore((state) => state.status);
  const errorCode = useHeartRateStore((state) => state.errorCode);
  const errorMessage = useHeartRateStore((state) => state.errorMessage);
  const currentBpm = useHeartRateStore((state) => state.currentBpm);
  const sensorContact = useHeartRateStore((state) => state.sensorContact);
  const connectedDevice = useHeartRateStore((state) => state.connectedDevice);
  const savedDevice = useHeartRateStore((state) => state.savedDevice);
  const discoveredDevices = useHeartRateStore((state) => state.discoveredDevices);
  const sessionStats = useHeartRateStore((state) => state.sessionStats);

  const startScan = useHeartRateStore((state) => state.startScan);
  const stopScan = useHeartRateStore((state) => state.stopScan);
  const connectToDevice = useHeartRateStore((state) => state.connectToDevice);
  const reconnectSavedDevice = useHeartRateStore((state) => state.reconnectSavedDevice);
  const disconnect = useHeartRateStore((state) => state.disconnect);

  const isScanning = status === 'scanning';
  const isConnecting = status === 'connecting' || status === 'reconnecting';
  const isConnected = status === 'connected';
  const isUnavailable = status === 'unavailable';

  const avgBpm =
    sessionStats.count > 0 ? Math.round(sessionStats.sum / sessionStats.count) : null;
  const maxBpm = sessionStats.max > 0 ? sessionStats.max : null;

  const getStatusLabel = (): string => {
    switch (status) {
      case 'connected':
        return t('ui.heart_rate.status_connected');
      case 'connecting':
        return t('ui.heart_rate.status_connecting');
      case 'reconnecting':
        return t('ui.heart_rate.status_reconnecting');
      case 'scanning':
        return t('ui.heart_rate.status_scanning');
      case 'unavailable':
        return t('ui.heart_rate.status_unavailable');
      case 'error':
        if (errorCode === 'permission_denied') {
          return t('ui.heart_rate.permission_denied');
        }
        return errorMessage || t('ui.heart_rate.connection_failed');
      default:
        return t('ui.heart_rate.status_idle');
    }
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
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <View style={styles.headerTitleRow}>
              <Ionicons name="heart" size={20} color={HEART_RATE_ACTIVE_COLOR} />
              <Text style={[styles.title, { color: colors.text }]}>
                {t('ui.heart_rate.modal_title')}
              </Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityLabel={t('ui.heart_rate.close')}
            >
              <Ionicons name="close" size={22} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          <ScrollView
            style={styles.body}
            contentContainerStyle={styles.bodyContent}
            showsVerticalScrollIndicator={false}
          >
            {/* 現在の接続状態カード */}
            <View
              style={[
                styles.statusCard,
                {
                  backgroundColor: colors.background,
                  borderColor: isConnected
                    ? 'rgba(239, 68, 68, 0.4)'
                    : status === 'error'
                      ? colors.danger
                      : colors.border,
                },
              ]}
            >
              <View style={styles.statusTopRow}>
                <Text
                  style={[
                    styles.statusText,
                    {
                      color:
                        status === 'error'
                          ? colors.danger
                          : isConnected
                            ? colors.text
                            : colors.textMuted,
                    },
                  ]}
                >
                  {getStatusLabel()}
                </Text>
                {(isScanning || isConnecting) && (
                  <ActivityIndicator size="small" color={colors.primary} />
                )}
              </View>

              {isConnected && connectedDevice && (
                <View style={styles.connectedInfo}>
                  <Text style={[styles.deviceNameLarge, { color: colors.text }]}>
                    {connectedDevice.name}
                  </Text>
                  <View style={styles.bpmHeroRow}>
                    <Text style={[styles.bpmHeroValue, { color: HEART_RATE_ACTIVE_COLOR }]}>
                      {sensorContact === false || currentBpm === null ? '--' : currentBpm}
                    </Text>
                    <Text style={[styles.bpmHeroUnit, { color: colors.textMuted }]}>
                      {t('ui.heart_rate.bpm_unit')}
                    </Text>
                  </View>
                  {sensorContact === false && (
                    <Text style={[styles.helperText, { color: colors.textMuted }]}>
                      {t('ui.heart_rate.sensor_no_contact')}
                    </Text>
                  )}
                  {(avgBpm !== null || maxBpm !== null) && (
                    <Text style={[styles.sessionMetaText, { color: colors.textMuted }]}>
                      {t('ui.heart_rate.avg_short')}: {avgBpm ?? '-'} /{' '}
                      {t('ui.heart_rate.max_short')}: {maxBpm ?? '-'}{' '}
                      {t('ui.heart_rate.bpm_unit')}
                    </Text>
                  )}
                  <TouchableOpacity
                    onPress={() => disconnect()}
                    style={[styles.secondaryBtn, { borderColor: colors.danger }]}
                  >
                    <Text style={[styles.secondaryBtnText, { color: colors.danger }]}>
                      {t('ui.heart_rate.disconnect')}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>

            {isUnavailable ? (
              <View
                style={[
                  styles.guideBox,
                  { backgroundColor: colors.background, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.guideBody, { color: colors.textMuted }]}>
                  {t('ui.heart_rate.unavailable_message')}
                </Text>
              </View>
            ) : (
              <>
                {/* 前回接続デバイス */}
                {savedDevice && !isConnected && (
                  <View
                    style={[
                      styles.savedCard,
                      { backgroundColor: colors.background, borderColor: colors.border },
                    ]}
                  >
                    <View style={styles.savedHeader}>
                      <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>
                        {t('ui.heart_rate.saved_device_label')}
                      </Text>
                      <TouchableOpacity
                        onPress={() => disconnect({ forgetDevice: true })}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      >
                        <Text style={[styles.forgetText, { color: colors.danger }]}>
                          {t('ui.heart_rate.forget_device')}
                        </Text>
                      </TouchableOpacity>
                    </View>
                    <Text style={[styles.savedName, { color: colors.text }]}>
                      {savedDevice.name}
                    </Text>
                    <TouchableOpacity
                      disabled={isConnecting}
                      onPress={() => reconnectSavedDevice()}
                      style={[
                        styles.primaryBtn,
                        { backgroundColor: colors.primary, opacity: isConnecting ? 0.6 : 1 },
                      ]}
                    >
                      <Ionicons name="bluetooth" size={18} color="#ffffff" />
                      <Text style={styles.primaryBtnText}>
                        {t('ui.heart_rate.reconnect_saved')}
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}

                {/* スキャン操作ボタン */}
                {!isConnected && (
                  <TouchableOpacity
                    disabled={isConnecting}
                    onPress={() => (isScanning ? stopScan() : startScan())}
                    style={[
                      styles.primaryBtn,
                      {
                        backgroundColor: isScanning ? colors.border : colors.primary,
                        opacity: isConnecting ? 0.6 : 1,
                      },
                    ]}
                  >
                    <Ionicons
                      name={isScanning ? 'stop-circle-outline' : 'search'}
                      size={18}
                      color={isScanning ? colors.text : '#ffffff'}
                    />
                    <Text
                      style={[
                        styles.primaryBtnText,
                        isScanning && { color: colors.text },
                      ]}
                    >
                      {isScanning
                        ? t('ui.heart_rate.scan_stop')
                        : t('ui.heart_rate.scan_start')}
                    </Text>
                  </TouchableOpacity>
                )}

                {/* 検出デバイス一覧 */}
                {!isConnected && (discoveredDevices.length > 0 || isScanning) && (
                  <View style={styles.listSection}>
                    <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>
                      {t('ui.heart_rate.discovered_devices')}
                    </Text>
                    {discoveredDevices.length === 0 ? (
                      <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                        {t('ui.heart_rate.status_scanning')}
                      </Text>
                    ) : (
                      discoveredDevices.map((device) => (
                        <TouchableOpacity
                          key={device.id}
                          disabled={isConnecting}
                          onPress={() => connectToDevice(device)}
                          style={[
                            styles.deviceItem,
                            {
                              backgroundColor: colors.background,
                              borderColor: colors.border,
                            },
                          ]}
                        >
                          <View style={styles.deviceItemLeft}>
                            <Ionicons
                              name="bluetooth-outline"
                              size={18}
                              color={colors.primary}
                            />
                            <Text style={[styles.deviceItemName, { color: colors.text }]}>
                              {device.name}
                            </Text>
                          </View>
                          <Ionicons
                            name="chevron-forward"
                            size={18}
                            color={colors.textMuted}
                          />
                        </TouchableOpacity>
                      ))
                    )}
                  </View>
                )}

                {/* Fitbit Air 接続ガイド */}
                <View
                  style={[
                    styles.guideBox,
                    { backgroundColor: colors.background, borderColor: colors.border },
                  ]}
                >
                  <View style={styles.guideTitleRow}>
                    <Ionicons
                      name="information-circle-outline"
                      size={16}
                      color={colors.primary}
                    />
                    <Text style={[styles.guideTitle, { color: colors.text }]}>
                      {t('ui.heart_rate.fitbit_guide_title')}
                    </Text>
                  </View>
                  <Text style={[styles.guideBody, { color: colors.textMuted }]}>
                    {t('ui.heart_rate.fitbit_guide_body')}
                  </Text>
                </View>
              </>
            )}
          </ScrollView>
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
    maxHeight: '85%',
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
  closeBtn: {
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
  statusCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
    gap: 8,
  },
  statusTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  statusText: {
    fontSize: 14,
    fontWeight: '600',
    flex: 1,
  },
  connectedInfo: {
    gap: 8,
    marginTop: 4,
  },
  deviceNameLarge: {
    fontSize: 16,
    fontWeight: '700',
  },
  bpmHeroRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  bpmHeroValue: {
    fontSize: 34,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  bpmHeroUnit: {
    fontSize: 14,
    fontWeight: '600',
  },
  helperText: {
    fontSize: 12,
  },
  sessionMetaText: {
    fontSize: 13,
    fontWeight: '600',
  },
  savedCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  savedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  forgetText: {
    fontSize: 12,
    fontWeight: '600',
  },
  savedName: {
    fontSize: 15,
    fontWeight: '700',
  },
  primaryBtn: {
    minHeight: 44,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  primaryBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
  },
  secondaryBtn: {
    minHeight: 40,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  listSection: {
    gap: 8,
  },
  emptyText: {
    fontSize: 13,
    paddingVertical: 8,
  },
  deviceItem: {
    minHeight: 48,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  deviceItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  deviceItemName: {
    fontSize: 15,
    fontWeight: '600',
  },
  guideBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 6,
  },
  guideTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  guideTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  guideBody: {
    fontSize: 12,
    lineHeight: 18,
  },
});
