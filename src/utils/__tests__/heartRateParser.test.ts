import {
  HR_MEASUREMENT_CHAR_FULL_UUID,
  HR_MEASUREMENT_CHAR_SHORT_UUID,
  HR_SERVICE_FULL_UUID,
  HR_SERVICE_SHORT_UUID,
  normalizeBleUuid,
  parseHeartRateMeasurement,
} from '../heartRateParser';

describe('heartRateParser', () => {
  describe('parseHeartRateMeasurement', () => {
    it('8bit BPM データを正しくデコードする', () => {
      expect(parseHeartRateMeasurement([0x00, 138])).toEqual({
        bpm: 138,
        sensorContactSupported: false,
        sensorContactDetected: false,
      });
    });

    it('16bit BPM データを正しくデコードする', () => {
      expect(parseHeartRateMeasurement([0x01, 0xa0, 0x00])).toEqual({
        bpm: 160,
        sensorContactSupported: false,
        sensorContactDetected: false,
      });
    });

    it('16bit フラグで範囲外 (260 bpm) の場合は null を返す', () => {
      expect(parseHeartRateMeasurement([0x01, 0x04, 0x01])).toBeNull();
    });

    it('センサー接触ありフラグを正しく解釈する', () => {
      expect(parseHeartRateMeasurement([0x06, 125])).toEqual({
        bpm: 125,
        sensorContactSupported: true,
        sensorContactDetected: true,
      });
    });

    it('センサー非接触かつ bpm=0 の場合は接触なし状態を返す', () => {
      expect(parseHeartRateMeasurement([0x04, 0])).toEqual({
        bpm: 0,
        sensorContactSupported: true,
        sensorContactDetected: false,
      });
    });

    it('Uint8Array でも正しくデコードする', () => {
      expect(parseHeartRateMeasurement(new Uint8Array([0x06, 145]))).toEqual({
        bpm: 145,
        sensorContactSupported: true,
        sensorContactDetected: true,
      });
    });

    it('空配列や1バイトのみの場合は null を返す', () => {
      expect(parseHeartRateMeasurement([])).toBeNull();
      expect(parseHeartRateMeasurement([0x00])).toBeNull();
      expect(parseHeartRateMeasurement([0x01, 0x80])).toBeNull();
    });

    it('有効範囲外 (30未満 / 250超) の異常値は null を返す', () => {
      expect(parseHeartRateMeasurement([0x00, 10])).toBeNull();
      expect(parseHeartRateMeasurement([0x00, 29])).toBeNull();
      expect(parseHeartRateMeasurement([0x01, 0x2c, 0x01])).toBeNull(); // 300
    });
  });

  describe('normalizeBleUuid', () => {
    it('128bit 標準 Bluetooth UUID を 4文字短縮形に正規化する', () => {
      expect(normalizeBleUuid(HR_SERVICE_FULL_UUID)).toBe(HR_SERVICE_SHORT_UUID);
      expect(normalizeBleUuid('00002A37-0000-1000-8000-00805F9B34FB')).toBe(
        HR_MEASUREMENT_CHAR_SHORT_UUID
      );
    });

    it('すでに短縮形やカスタム UUID の場合は小文字化して返す', () => {
      expect(normalizeBleUuid('180D')).toBe('180d');
      expect(normalizeBleUuid('  ABCDEF01-1234-5678-90AB-CDEF12345678  ')).toBe(
        'abcdef01-1234-5678-90ab-cdef12345678'
      );
    });
  });
});
