export const HR_SERVICE_SHORT_UUID = '180d';
export const HR_MEASUREMENT_CHAR_SHORT_UUID = '2a37';
export const HR_SERVICE_FULL_UUID = '0000180d-0000-1000-8000-00805f9b34fb';
export const HR_MEASUREMENT_CHAR_FULL_UUID = '00002a37-0000-1000-8000-00805f9b34fb';

export interface ParsedHeartRate {
  bpm: number;
  sensorContactSupported: boolean;
  sensorContactDetected: boolean;
}

const MIN_VALID_BPM = 30;
const MAX_VALID_BPM = 250;

/**
 * Bluetooth SIG Heart Rate Measurement (0x2A37) ペイロードをデコードする。
 */
export function parseHeartRateMeasurement(bytes: number[] | Uint8Array): ParsedHeartRate | null {
  if (!bytes || bytes.length < 2) {
    return null;
  }

  const flags = bytes[0];
  const is16Bit = (flags & 0x01) !== 0;
  const sensorContactSupported = (flags & 0x04) !== 0;
  const sensorContactDetected = (flags & 0x02) !== 0;

  let bpm: number;
  if (is16Bit) {
    if (bytes.length < 3) {
      return null;
    }
    bpm = bytes[1] | (bytes[2] << 8);
  } else {
    bpm = bytes[1];
  }

  if (sensorContactSupported && !sensorContactDetected && bpm === 0) {
    return {
      bpm: 0,
      sensorContactSupported: true,
      sensorContactDetected: false,
    };
  }

  if (bpm < MIN_VALID_BPM || bpm > MAX_VALID_BPM) {
    return null;
  }

  return {
    bpm,
    sensorContactSupported,
    sensorContactDetected,
  };
}

/**
 * BLE UUID を小文字化し、標準 Bluetooth Base UUID (0000xxxx-0000-1000-8000-00805f9b34fb) の場合は
 * 4文字短縮 UUID (xxxx) へ正規化する。
 */
export function normalizeBleUuid(uuid: string): string {
  const lower = (uuid || '').trim().toLowerCase();
  const baseMatch = /^0000([0-9a-f]{4})-0000-1000-8000-00805f9b34fb$/.exec(lower);
  if (baseMatch) {
    return baseMatch[1];
  }
  return lower;
}
