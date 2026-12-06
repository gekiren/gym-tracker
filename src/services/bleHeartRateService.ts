import {
  NativeModules,
  PermissionsAndroid,
  Platform,
  TurboModuleRegistry,
  type EventSubscription,
} from 'react-native';
import type BleManagerType from 'react-native-ble-manager';
import type {
  BleDisconnectPeripheralEvent,
  BleDiscoverPeripheralEvent,
  BleManagerDidUpdateValueForCharacteristicEvent,
  BleStopScanEvent,
} from 'react-native-ble-manager';
import {
  HR_MEASUREMENT_CHAR_FULL_UUID,
  HR_MEASUREMENT_CHAR_SHORT_UUID,
  HR_SERVICE_FULL_UUID,
  HR_SERVICE_SHORT_UUID,
  normalizeBleUuid,
  parseHeartRateMeasurement,
  type ParsedHeartRate,
} from '../utils/heartRateParser';

export interface BleHeartRateDevice {
  id: string;
  name: string;
  rssi?: number;
}

export interface BleHeartRateCallbacks {
  onDeviceDiscovered: (device: BleHeartRateDevice) => void;
  onScanStopped: () => void;
  onHeartRateSample: (sample: ParsedHeartRate) => void;
  onDisconnected: (peripheralId: string) => void;
}

let cachedBleManager: typeof BleManagerType | null | undefined;
let isInitialized = false;
let activeSubscriptions: EventSubscription[] = [];
let activeNotificationTarget: {
  deviceId: string;
  serviceUuid: string;
  characteristicUuid: string;
} | null = null;

function hasNativeBleModule(): boolean {
  if (Platform.OS === 'web') return false;
  try {
    const turbo = TurboModuleRegistry?.get?.('BleManager');
    if (turbo) return true;
  } catch {
    // ignore
  }
  return Boolean((NativeModules as Record<string, unknown>)?.BleManager);
}

function getBleManager(): typeof BleManagerType | null {
  if (Platform.OS === 'web') return null;
  if (cachedBleManager !== undefined) {
    return cachedBleManager;
  }
  if (!hasNativeBleModule()) {
    cachedBleManager = null;
    return null;
  }
  try {
    // 遅延ロードにより、ネイティブ未搭載の旧バイナリやWebバンドルでのクラッシュを防ぐ
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('react-native-ble-manager');
    cachedBleManager = (mod?.default || mod) as typeof BleManagerType;
    return cachedBleManager;
  } catch (error) {
    console.warn('[BLE HeartRate] Failed to load react-native-ble-manager:', error);
    cachedBleManager = null;
    return null;
  }
}

export function isBleHeartRateAvailable(): boolean {
  return getBleManager() !== null;
}

export async function requestBlePermissions(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  if (Platform.OS === 'ios') return true;

  if (Platform.OS !== 'android') return false;

  try {
    const apiLevel = typeof Platform.Version === 'number'
      ? Platform.Version
      : parseInt(String(Platform.Version), 10);

    if (apiLevel >= 31) {
      const scanPerm = PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN;
      const connectPerm = PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT;
      const targets = [scanPerm, connectPerm].filter(Boolean);
      if (targets.length === 0) return false;

      const results = await PermissionsAndroid.requestMultiple(targets);
      return targets.every(
        (perm) => results[perm] === PermissionsAndroid.RESULTS.GRANTED
      );
    }

    const locationPerm = PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION;
    if (!locationPerm) return true;
    const granted = await PermissionsAndroid.request(locationPerm);
    return granted === PermissionsAndroid.RESULTS.GRANTED;
  } catch (error) {
    console.warn('[BLE HeartRate] Permission request failed:', error);
    return false;
  }
}

export async function hasBlePermissions(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  if (Platform.OS === 'ios') return true;
  if (Platform.OS !== 'android') return false;

  try {
    const apiLevel = typeof Platform.Version === 'number'
      ? Platform.Version
      : parseInt(String(Platform.Version), 10);

    if (apiLevel >= 31) {
      const scanPerm = PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN;
      const connectPerm = PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT;
      const targets = [scanPerm, connectPerm].filter(Boolean);
      if (targets.length === 0) return false;

      const checks = await Promise.all(targets.map((perm) => PermissionsAndroid.check(perm)));
      return checks.every(Boolean);
    }

    const locationPerm = PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION;
    if (!locationPerm) return true;
    return await PermissionsAndroid.check(locationPerm);
  } catch {
    return false;
  }
}

async function ensureStarted(): Promise<typeof BleManagerType> {
  const bleManager = getBleManager();
  if (!bleManager) {
    throw new Error('BLE_UNAVAILABLE');
  }
  if (!isInitialized) {
    await bleManager.start({ showAlert: false });
    isInitialized = true;
  }
  return bleManager;
}

export function clearBleListeners(): void {
  for (const sub of activeSubscriptions) {
    try {
      sub.remove();
    } catch {
      // ignore cleanup errors
    }
  }
  activeSubscriptions = [];
}

export function attachBleListeners(callbacks: BleHeartRateCallbacks): boolean {
  const bleManager = getBleManager();
  if (!bleManager) return false;

  clearBleListeners();

  activeSubscriptions.push(
    bleManager.onDiscoverPeripheral((peripheral: BleDiscoverPeripheralEvent) => {
      if (!peripheral?.id) return;
      const deviceName =
        peripheral.name?.trim() ||
        peripheral.advertising?.localName?.trim() ||
        'Heart Rate Sensor';

      callbacks.onDeviceDiscovered({
        id: peripheral.id,
        name: deviceName,
        rssi: typeof peripheral.rssi === 'number' ? peripheral.rssi : undefined,
      });
    })
  );

  activeSubscriptions.push(
    bleManager.onStopScan((_event: BleStopScanEvent) => {
      callbacks.onScanStopped();
    })
  );

  activeSubscriptions.push(
    bleManager.onDidUpdateValueForCharacteristic(
      (event: BleManagerDidUpdateValueForCharacteristicEvent) => {
        if (!event?.value) return;
        const normalizedChar = normalizeBleUuid(event.characteristic || '');
        if (normalizedChar && normalizedChar !== HR_MEASUREMENT_CHAR_SHORT_UUID) {
          return;
        }
        const parsed = parseHeartRateMeasurement(event.value);
        if (parsed) {
          callbacks.onHeartRateSample(parsed);
        }
      }
    )
  );

  activeSubscriptions.push(
    bleManager.onDisconnectPeripheral((event: BleDisconnectPeripheralEvent) => {
      if (event?.peripheral) {
        if (activeNotificationTarget?.deviceId === event.peripheral) {
          activeNotificationTarget = null;
        }
        callbacks.onDisconnected(event.peripheral);
      }
    })
  );

  return true;
}

export async function startHeartRateScan(seconds: number = 12): Promise<void> {
  const bleManager = await ensureStarted();
  const hasPermission = await requestBlePermissions();
  if (!hasPermission) {
    throw new Error('BLE_PERMISSION_DENIED');
  }

  if (Platform.OS === 'android') {
    try {
      await bleManager.enableBluetooth();
    } catch {
      // ユーザーがBluetooth有効化を拒否または既に有効な場合でもスキャン試行へ進めるか判定
    }
  }

  await bleManager.scan({
    serviceUUIDs: [HR_SERVICE_FULL_UUID],
    seconds,
    allowDuplicates: false,
  });
}

export async function stopHeartRateScan(): Promise<void> {
  const bleManager = getBleManager();
  if (!bleManager) return;
  try {
    await bleManager.stopScan();
  } catch {
    // ignore if already stopped
  }
}

export async function waitForDeviceInQuickScan(
  deviceId: string,
  timeoutMs: number = 4000
): Promise<boolean> {
  const bleManager = await ensureStarted();
  const targetIdLower = deviceId.trim().toLowerCase();
  let tempSub: EventSubscription | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const cleanupTemp = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    if (tempSub) {
      try {
        tempSub.remove();
      } catch {
        // ignore
      }
      tempSub = null;
    }
  };

  try {
    return await new Promise<boolean>((resolve) => {
      let settled = false;
      const finish = (found: boolean) => {
        if (settled) return;
        settled = true;
        resolve(found);
      };

      tempSub = bleManager.onDiscoverPeripheral((peripheral: BleDiscoverPeripheralEvent) => {
        if (peripheral?.id && peripheral.id.trim().toLowerCase() === targetIdLower) {
          finish(true);
        }
      });

      timer = setTimeout(() => {
        finish(false);
      }, timeoutMs);

      const seconds = Math.max(1, Math.ceil(timeoutMs / 1000));
      bleManager
        .scan({
          serviceUUIDs: [HR_SERVICE_FULL_UUID],
          seconds,
          allowDuplicates: false,
        })
        .catch(() => {
          finish(false);
        });
    });
  } catch {
    return false;
  } finally {
    cleanupTemp();
    await stopHeartRateScan();
  }
}

export async function connectAndSubscribeHeartRate(deviceId: string): Promise<void> {
  const bleManager = await ensureStarted();
  const hasPermission = await requestBlePermissions();
  if (!hasPermission) {
    throw new Error('BLE_PERMISSION_DENIED');
  }

  try {
    await bleManager.stopScan();
  } catch {
    // ignore
  }

  await bleManager.connect(deviceId);
  const info = await bleManager.retrieveServices(deviceId);

  let resolvedServiceUuid = HR_SERVICE_FULL_UUID;
  let resolvedCharUuid = HR_MEASUREMENT_CHAR_FULL_UUID;

  if (Array.isArray(info?.characteristics)) {
    const hrChar = info.characteristics.find(
      (c) =>
        normalizeBleUuid(c.service) === HR_SERVICE_SHORT_UUID &&
        normalizeBleUuid(c.characteristic) === HR_MEASUREMENT_CHAR_SHORT_UUID
    );
    if (hrChar) {
      resolvedServiceUuid = hrChar.service;
      resolvedCharUuid = hrChar.characteristic;
    } else {
      const anyHrChar = info.characteristics.find(
        (c) => normalizeBleUuid(c.characteristic) === HR_MEASUREMENT_CHAR_SHORT_UUID
      );
      if (anyHrChar) {
        resolvedServiceUuid = anyHrChar.service;
        resolvedCharUuid = anyHrChar.characteristic;
      }
    }
  }

  await bleManager.startNotification(deviceId, resolvedServiceUuid, resolvedCharUuid);
  activeNotificationTarget = {
    deviceId,
    serviceUuid: resolvedServiceUuid,
    characteristicUuid: resolvedCharUuid,
  };
}

export async function disconnectHeartRateDevice(deviceId?: string | null): Promise<void> {
  const bleManager = getBleManager();
  if (!bleManager) return;

  const targetId = deviceId || activeNotificationTarget?.deviceId;
  if (!targetId) return;

  if (
    activeNotificationTarget &&
    activeNotificationTarget.deviceId === targetId
  ) {
    try {
      await bleManager.stopNotification(
        targetId,
        activeNotificationTarget.serviceUuid,
        activeNotificationTarget.characteristicUuid
      );
    } catch {
      // ignore if already disconnected
    }
    activeNotificationTarget = null;
  }

  try {
    await bleManager.disconnect(targetId, true);
  } catch {
    // ignore disconnect errors
  }
}
