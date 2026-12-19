import { create } from 'zustand';
import { getSettings, saveSetting } from '../db/repositories/settingsRepository';
import {
  attachBleListeners,
  clearBleListeners,
  connectAndSubscribeHeartRate,
  disconnectHeartRateDevice,
  hasBlePermissions,
  isBleHeartRateAvailable,
  startHeartRateScan,
  stopHeartRateScan,
  waitForDeviceInQuickScan,
  type BleHeartRateDevice,
} from '../services/bleHeartRateService';
import {
  EMPTY_HEART_RATE_ACCUMULATOR,
  addHeartRateSample,
  finalizeSetHeartRateMetrics,
  isValidBpm,
  summarizeHeartRateAccumulator,
  type HeartRateAccumulator,
  type HeartRateSessionSummary,
  type SetHeartRateMetrics,
} from '../utils/heartRateMetrics';
import { registerHeartRateSessionBridge } from '../utils/heartRateSessionBridge';
import { useWorkoutStore } from './workoutStore';

export type HeartRateConnectionStatus =
  | 'idle'
  | 'scanning'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'unavailable'
  | 'error';

const SETTING_DEVICE_ID = 'ble_hr_device_id';
const SETTING_DEVICE_NAME = 'ble_hr_device_name';
const RECONNECT_DELAYS_MS = [2000, 4000, 6000];

export type HeartRateSessionStats = HeartRateAccumulator;

interface HeartRateState {
  status: HeartRateConnectionStatus;
  errorCode: 'permission_denied' | 'unavailable' | 'connection_failed' | null;
  errorMessage: string | null;
  currentBpm: number | null;
  sensorContact: boolean | null;
  connectedDevice: BleHeartRateDevice | null;
  savedDevice: BleHeartRateDevice | null;
  discoveredDevices: BleHeartRateDevice[];
  sessionStats: HeartRateSessionStats;
  currentSetStats: HeartRateAccumulator;
  restEndBpm: number | null;
  manuallyDisconnectedInSession: boolean;

  loadSavedDevice: () => Promise<void>;
  startScan: () => Promise<void>;
  stopScan: () => Promise<void>;
  connectToDevice: (device: BleHeartRateDevice) => Promise<boolean>;
  reconnectSavedDevice: () => Promise<boolean>;
  autoConnectOnTimerStart: () => Promise<boolean>;
  disconnect: (options?: { forgetDevice?: boolean }) => Promise<void>;
  markRestFinishedAndStartSet: () => void;
  consumeSetHeartRateSummary: () => SetHeartRateMetrics;
  getSessionSummary: () => HeartRateSessionSummary;
  resetSessionAndDisconnect: () => Promise<void>;
}

let intentionalDisconnect = false;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let reconnectAttempt = 0;

function clearReconnectTimer(): void {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

function sortDiscoveredDevices(devices: BleHeartRateDevice[]): BleHeartRateDevice[] {
  return [...devices].sort((a, b) => {
    const aFitbit = a.name.toLowerCase().includes('fitbit') ? 1 : 0;
    const bFitbit = b.name.toLowerCase().includes('fitbit') ? 1 : 0;
    if (aFitbit !== bFitbit) return bFitbit - aFitbit;
    return (b.rssi ?? -999) - (a.rssi ?? -999);
  });
}

function ensureBleListenersAttached(
  set: (partial: Partial<HeartRateState> | ((state: HeartRateState) => Partial<HeartRateState>)) => void,
  get: () => HeartRateState
): boolean {
  return attachBleListeners({
    onDeviceDiscovered: (device) => {
      set((state) => {
        const idx = state.discoveredDevices.findIndex((d) => d.id === device.id);
        let nextList: BleHeartRateDevice[];
        if (idx >= 0) {
          nextList = state.discoveredDevices.map((d, i) =>
            i === idx ? { ...d, name: device.name || d.name, rssi: device.rssi ?? d.rssi } : d
          );
        } else {
          nextList = [...state.discoveredDevices, device];
        }
        return { discoveredDevices: sortDiscoveredDevices(nextList) };
      });
    },
    onScanStopped: () => {
      set((state) => (state.status === 'scanning' ? { status: 'idle' } : {}));
    },
    onHeartRateSample: (sample) => {
      if (sample.sensorContactSupported && !sample.sensorContactDetected && sample.bpm === 0) {
        set({
          currentBpm: null,
          sensorContact: false,
        });
        return;
      }

      set((state) => ({
        status: 'connected',
        currentBpm: sample.bpm,
        sensorContact: sample.sensorContactSupported ? sample.sensorContactDetected : true,
        errorCode: null,
        errorMessage: null,
        sessionStats: addHeartRateSample(state.sessionStats, sample.bpm),
        currentSetStats: addHeartRateSample(state.currentSetStats, sample.bpm),
      }));
    },
    onDisconnected: (peripheralId) => {
      const current = get();
      if (current.connectedDevice && current.connectedDevice.id !== peripheralId) {
        return;
      }

      if (intentionalDisconnect) {
        set({
          status: isBleHeartRateAvailable() ? 'idle' : 'unavailable',
          currentBpm: null,
          sensorContact: null,
          connectedDevice: null,
        });
        return;
      }

      const lastDevice = current.connectedDevice || current.savedDevice;
      const isWorkoutActive = useWorkoutStore.getState().isActive;

      if (!isWorkoutActive || !lastDevice) {
        set({
          status: 'idle',
          currentBpm: null,
          sensorContact: null,
          connectedDevice: null,
        });
        return;
      }

      const scheduleNextReconnect = () => {
        if (reconnectAttempt >= RECONNECT_DELAYS_MS.length) {
          set({
            status: 'error',
            errorCode: 'connection_failed',
            errorMessage: null,
            currentBpm: null,
            sensorContact: null,
            connectedDevice: null,
          });
          return;
        }

        const delayMs = RECONNECT_DELAYS_MS[reconnectAttempt];
        reconnectAttempt += 1;
        set({
          status: 'reconnecting',
          currentBpm: null,
          sensorContact: null,
        });

        clearReconnectTimer();
        reconnectTimer = setTimeout(async () => {
          if (intentionalDisconnect || !useWorkoutStore.getState().isActive) {
            return;
          }
          try {
            await connectAndSubscribeHeartRate(lastDevice.id);
            reconnectAttempt = 0;
            set({
              status: 'connected',
              connectedDevice: lastDevice,
              errorCode: null,
              errorMessage: null,
            });
          } catch {
            if (!intentionalDisconnect && useWorkoutStore.getState().isActive) {
              scheduleNextReconnect();
            }
          }
        }, delayMs);
      };

      scheduleNextReconnect();
    },
  });
}

export const useHeartRateStore = create<HeartRateState>((set, get) => ({
  status: isBleHeartRateAvailable() ? 'idle' : 'unavailable',
  errorCode: null,
  errorMessage: null,
  currentBpm: null,
  sensorContact: null,
  connectedDevice: null,
  savedDevice: null,
  discoveredDevices: [],
  sessionStats: { ...EMPTY_HEART_RATE_ACCUMULATOR },
  currentSetStats: { ...EMPTY_HEART_RATE_ACCUMULATOR },
  restEndBpm: null,
  manuallyDisconnectedInSession: false,

  loadSavedDevice: async () => {
    const available = isBleHeartRateAvailable();
    try {
      const allSettings = await getSettings();
      const id = allSettings[SETTING_DEVICE_ID]?.trim();
      const name = allSettings[SETTING_DEVICE_NAME]?.trim();
      const savedDevice = id ? { id, name: name || 'Fitbit Air' } : null;

      set((state) => ({
        savedDevice,
        status: !available
          ? 'unavailable'
          : state.status === 'unavailable'
            ? 'idle'
            : state.status,
      }));
    } catch (error) {
      console.warn('[HeartRateStore] Failed to load saved device:', error);
      if (!available) {
        set({ status: 'unavailable' });
      }
    }
  },

  startScan: async () => {
    if (!isBleHeartRateAvailable()) {
      set({
        status: 'unavailable',
        errorCode: 'unavailable',
        errorMessage: null,
      });
      return;
    }

    intentionalDisconnect = false;
    clearReconnectTimer();
    ensureBleListenersAttached(set, get);

    set({
      status: 'scanning',
      discoveredDevices: [],
      errorCode: null,
      errorMessage: null,
    });

    try {
      await startHeartRateScan(12);
    } catch (error: any) {
      const msg = String(error?.message || error || '');
      if (msg === 'BLE_PERMISSION_DENIED') {
        set({ status: 'error', errorCode: 'permission_denied', errorMessage: null });
      } else if (msg === 'BLE_UNAVAILABLE') {
        set({ status: 'unavailable', errorCode: 'unavailable', errorMessage: null });
      } else {
        set({
          status: 'error',
          errorCode: 'connection_failed',
          errorMessage: msg || null,
        });
      }
    }
  },

  stopScan: async () => {
    await stopHeartRateScan();
    set((state) => (state.status === 'scanning' ? { status: 'idle' } : {}));
  },

  connectToDevice: async (device: BleHeartRateDevice) => {
    if (!isBleHeartRateAvailable()) {
      set({ status: 'unavailable', errorCode: 'unavailable', errorMessage: null });
      return false;
    }

    intentionalDisconnect = false;
    reconnectAttempt = 0;
    clearReconnectTimer();
    ensureBleListenersAttached(set, get);

    set({
      status: 'connecting',
      errorCode: null,
      errorMessage: null,
      manuallyDisconnectedInSession: false,
    });

    try {
      await connectAndSubscribeHeartRate(device.id);
      await saveSetting(SETTING_DEVICE_ID, device.id);
      await saveSetting(SETTING_DEVICE_NAME, device.name);

      set({
        status: 'connected',
        connectedDevice: device,
        savedDevice: device,
        currentBpm: null,
        sensorContact: null,
        errorCode: null,
        errorMessage: null,
      });
      return true;
    } catch (error: any) {
      const msg = String(error?.message || error || '');
      if (msg === 'BLE_PERMISSION_DENIED') {
        set({ status: 'error', errorCode: 'permission_denied', errorMessage: null });
      } else {
        set({
          status: 'error',
          errorCode: 'connection_failed',
          errorMessage: msg || null,
          connectedDevice: null,
        });
      }
      return false;
    }
  },

  reconnectSavedDevice: async () => {
    const target = get().savedDevice || get().connectedDevice;
    if (!target) return false;
    return get().connectToDevice(target);
  },

  autoConnectOnTimerStart: async () => {
    if (!isBleHeartRateAvailable()) return false;

    if (!get().savedDevice) {
      await get().loadSavedDevice();
    }

    const state = get();
    const target = state.savedDevice;
    if (
      !target ||
      state.manuallyDisconnectedInSession ||
      state.connectedDevice !== null ||
      state.status === 'connected' ||
      state.status === 'connecting' ||
      state.status === 'reconnecting' ||
      state.status === 'scanning' ||
      state.status === 'unavailable'
    ) {
      return false;
    }

    const permitted = await hasBlePermissions();
    if (!permitted) {
      return false;
    }

    intentionalDisconnect = false;
    reconnectAttempt = 0;
    clearReconnectTimer();
    ensureBleListenersAttached(set, get);

    set({
      status: 'connecting',
      errorCode: null,
      errorMessage: null,
    });

    try {
      await connectAndSubscribeHeartRate(target.id);
      set({
        status: 'connected',
        connectedDevice: target,
        currentBpm: null,
        sensorContact: null,
        errorCode: null,
        errorMessage: null,
      });
      return true;
    } catch {
      try {
        const found = await waitForDeviceInQuickScan(target.id, 4000);
        if (found && !intentionalDisconnect) {
          await connectAndSubscribeHeartRate(target.id);
          set({
            status: 'connected',
            connectedDevice: target,
            currentBpm: null,
            sensorContact: null,
            errorCode: null,
            errorMessage: null,
          });
          return true;
        }
      } catch {
        // サイレント失敗として扱う
      }

      if (get().status === 'connecting') {
        set({
          status: 'idle',
          errorCode: null,
          errorMessage: null,
          connectedDevice: null,
        });
      }
      return false;
    }
  },

  disconnect: async (options) => {
    intentionalDisconnect = true;
    reconnectAttempt = 0;
    clearReconnectTimer();

    const targetId = get().connectedDevice?.id;
    await stopHeartRateScan();
    await disconnectHeartRateDevice(targetId);

    if (options?.forgetDevice) {
      try {
        await saveSetting(SETTING_DEVICE_ID, '');
        await saveSetting(SETTING_DEVICE_NAME, '');
      } catch (error) {
        console.warn('[HeartRateStore] Failed to clear saved device:', error);
      }
    }

    set((state) => ({
      status: isBleHeartRateAvailable() ? 'idle' : 'unavailable',
      currentBpm: null,
      sensorContact: null,
      connectedDevice: null,
      savedDevice: options?.forgetDevice ? null : state.savedDevice,
      manuallyDisconnectedInSession: true,
      errorCode: null,
      errorMessage: null,
    }));
  },

  markRestFinishedAndStartSet: () => {
    set((state) => {
      const restEndBpm = isValidBpm(state.currentBpm) ? state.currentBpm : null;
      const initialSetStats =
        restEndBpm !== null
          ? addHeartRateSample(EMPTY_HEART_RATE_ACCUMULATOR, restEndBpm)
          : { ...EMPTY_HEART_RATE_ACCUMULATOR };
      return {
        restEndBpm,
        currentSetStats: initialSetStats,
      };
    });
  },

  consumeSetHeartRateSummary: () => {
    const state = get();
    const summary = finalizeSetHeartRateMetrics(
      state.restEndBpm,
      state.currentBpm,
      state.currentSetStats
    );
    set({
      restEndBpm: null,
      currentSetStats: { ...EMPTY_HEART_RATE_ACCUMULATOR },
    });
    return summary;
  },

  getSessionSummary: () => {
    return summarizeHeartRateAccumulator(get().sessionStats);
  },

  resetSessionAndDisconnect: async () => {
    intentionalDisconnect = true;
    reconnectAttempt = 0;
    clearReconnectTimer();

    const targetId = get().connectedDevice?.id;
    try {
      await stopHeartRateScan();
      await disconnectHeartRateDevice(targetId);
    } catch {
      // ignore cleanup errors on workout finish
    }
    clearBleListeners();

    set({
      status: isBleHeartRateAvailable() ? 'idle' : 'unavailable',
      errorCode: null,
      errorMessage: null,
      currentBpm: null,
      sensorContact: null,
      connectedDevice: null,
      discoveredDevices: [],
      sessionStats: { ...EMPTY_HEART_RATE_ACCUMULATOR },
      currentSetStats: { ...EMPTY_HEART_RATE_ACCUMULATOR },
      restEndBpm: null,
      manuallyDisconnectedInSession: false,
    });
  },
}));

registerHeartRateSessionBridge({
  onRestFinished: () => useHeartRateStore.getState().markRestFinishedAndStartSet(),
  consumeSetSummary: () => useHeartRateStore.getState().consumeSetHeartRateSummary(),
});
