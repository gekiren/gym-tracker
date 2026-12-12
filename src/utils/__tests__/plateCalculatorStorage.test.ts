import { getDB, saveSetting } from '../../db/database';
import {
  createDefaultPlateCalculatorState,
  getCachedPlateCalculatorState,
  loadPlateCalculatorStateFromDB,
  parsePlateCalculatorState,
  PLATE_CALC_STORAGE_KEY,
  resetPlateCalculatorMemoryCacheForTest,
  savePlateCalculatorStateToDB,
  setCachedPlateCalculatorState,
} from '../plateCalculatorStorage';

jest.mock('../../db/database', () => ({
  getDB: jest.fn(),
  saveSetting: jest.fn(),
}));

describe('plateCalculatorStorage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetPlateCalculatorMemoryCacheForTest();
  });

  describe('parsePlateCalculatorState', () => {
    it('正常なJSONからスーパーセット状態とプレート配列を復元する', () => {
      const raw = JSON.stringify({
        mode: 'superset',
        weightUnit: 'kg',
        plateCalcBar: 20,
        isCustomBar: false,
        customBarText: '20',
        platesOnOneSide: [20, 2.5, 1.25],
        weight1Text: '27.5',
        weight2Text: '67.5',
      });

      expect(parsePlateCalculatorState(raw, 'kg')).toEqual({
        mode: 'superset',
        weightUnit: 'kg',
        plateCalcBar: 20,
        isCustomBar: false,
        customBarText: '20',
        platesOnOneSide: [20, 2.5, 1.25],
        weight1Text: '27.5',
        weight2Text: '67.5',
      });
    });

    it('重量単位が変わった場合はモードのみ引き継ぎ、バーやプレートを新単位で初期化する', () => {
      const raw = JSON.stringify({
        mode: 'superset',
        weightUnit: 'kg',
        plateCalcBar: 20,
        isCustomBar: false,
        customBarText: '20',
        platesOnOneSide: [20, 1.25],
        weight1Text: '27.5',
        weight2Text: '67.5',
      });

      expect(parsePlateCalculatorState(raw, 'lbs')).toEqual({
        mode: 'superset',
        weightUnit: 'lbs',
        plateCalcBar: 45,
        isCustomBar: false,
        customBarText: '45',
        platesOnOneSide: [],
        weight1Text: '',
        weight2Text: '',
      });
    });

    it('不正なJSONや配列・負数プレートを安全に扱う', () => {
      expect(parsePlateCalculatorState('{invalid-json', 'kg')).toBeNull();
      expect(parsePlateCalculatorState('[]', 'kg')).toBeNull();

      const partial = JSON.stringify({
        mode: 'unknown',
        weightUnit: 'kg',
        plateCalcBar: -5,
        platesOnOneSide: [20, 'bad', -10, 0, 5],
      });
      expect(parsePlateCalculatorState(partial, 'kg')).toEqual({
        mode: 'standard',
        weightUnit: 'kg',
        plateCalcBar: 20,
        isCustomBar: false,
        customBarText: '20',
        platesOnOneSide: [20, 5],
        weight1Text: '',
        weight2Text: '',
      });
    });
  });

  describe('memory cache & DB persistence', () => {
    it('メモリキャッシュに保存した状態を単位一致時はそのまま返し、単位変更時は変換する', () => {
      const saved = {
        ...createDefaultPlateCalculatorState('kg', 'superset'),
        weight1Text: '27.5',
        weight2Text: '42.5',
      };
      setCachedPlateCalculatorState(saved);
      expect(getCachedPlateCalculatorState('kg')).toEqual(saved);

      expect(getCachedPlateCalculatorState('lbs')).toEqual({
        mode: 'superset',
        weightUnit: 'lbs',
        plateCalcBar: 45,
        isCustomBar: false,
        customBarText: '45',
        platesOnOneSide: [],
        weight1Text: '',
        weight2Text: '',
      });
    });

    it('savePlateCalculatorStateToDB と loadPlateCalculatorStateFromDB で settings テーブルに永続化・復元する', async () => {
      const state = {
        mode: 'superset' as const,
        weightUnit: 'kg',
        plateCalcBar: 10,
        isCustomBar: true,
        customBarText: '12.5',
        platesOnOneSide: [10, 5],
        weight1Text: '27.5',
        weight2Text: '67.5',
      };
      const mockGetFirstAsync = jest.fn().mockResolvedValue({
        value: JSON.stringify(state),
      });
      (getDB as jest.Mock).mockReturnValue({ getFirstAsync: mockGetFirstAsync });
      (saveSetting as jest.Mock).mockResolvedValue(undefined);

      await savePlateCalculatorStateToDB(state);
      expect(saveSetting).toHaveBeenCalledWith(PLATE_CALC_STORAGE_KEY, JSON.stringify(state));

      resetPlateCalculatorMemoryCacheForTest();
      const loaded = await loadPlateCalculatorStateFromDB('kg');
      expect(mockGetFirstAsync).toHaveBeenCalledWith(
        'SELECT value FROM settings WHERE key = ?',
        [PLATE_CALC_STORAGE_KEY]
      );
      expect(loaded).toEqual(state);
    });

    it('DBエラー時でも例外を投げず安全にフォールバックする', async () => {
      (getDB as jest.Mock).mockImplementation(() => {
        throw new Error('DB not ready');
      });
      (saveSetting as jest.Mock).mockRejectedValue(new Error('DB write error'));

      await expect(loadPlateCalculatorStateFromDB('kg')).resolves.toBeNull();
      const state = createDefaultPlateCalculatorState('kg');
      await expect(savePlateCalculatorStateToDB(state)).resolves.toBeUndefined();
      expect(getCachedPlateCalculatorState('kg')).toEqual(state);
    });
  });
});
