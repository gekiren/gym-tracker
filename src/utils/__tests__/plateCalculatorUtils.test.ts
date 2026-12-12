import {
  calculateSupersetPlates,
  getAvailablePlates,
  getBarPresets,
  getPlateVisualSpec,
  groupPlatesSummary,
} from '../plateCalculatorUtils';

describe('plateCalculatorUtils', () => {
  describe('getAvailablePlates & getBarPresets', () => {
    it('kgとlbsで正しいプレート・バー重量プリセットを返す', () => {
      expect(getAvailablePlates('kg')).toEqual([25, 20, 15, 10, 5, 2.5, 1.25]);
      expect(getAvailablePlates('lbs')).toEqual([45, 35, 25, 10, 5, 2.5]);
      expect(getBarPresets('kg')).toEqual([20, 10, 7]);
      expect(getBarPresets('lbs')).toEqual([45, 35]);
    });
  });

  describe('groupPlatesSummary', () => {
    it('プレート配列を順番を維持したまま枚数グループにまとめる', () => {
      expect(groupPlatesSummary([20, 20, 5, 2.5])).toEqual([
        { weight: 20, count: 2 },
        { weight: 5, count: 1 },
        { weight: 2.5, count: 1 },
      ]);
      expect(groupPlatesSummary([])).toEqual([]);
    });
  });

  describe('getPlateVisualSpec', () => {
    it('kg/lbsそれぞれの定義済みプレート色とサイズを返す', () => {
      expect(getPlateVisualSpec(20, 'kg', '#000')).toEqual({ height: 56, width: 30, color: '#1e88e5' });
      expect(getPlateVisualSpec(45, 'lbs', '#000')).toEqual({ height: 56, width: 30, color: '#e53935' });
      expect(getPlateVisualSpec(99, 'kg', '#123')).toEqual({ height: 20, width: 8, color: '#123' });
    });
  });

  describe('calculateSupersetPlates', () => {
    it('27.5kgと67.5kg（バー20kg）で20kg×1枚のみの着脱を提案する', () => {
      const res = calculateSupersetPlates(27.5, 67.5, 20, 'kg');
      expect(res.commonPlates).toEqual([2.5, 1.25]);
      expect(res.weight1.extraPlates).toEqual([]);
      expect(res.weight1.allPlates).toEqual([2.5, 1.25]);
      expect(res.weight2.extraPlates).toEqual([20]);
      expect(res.weight2.allPlates).toEqual([2.5, 1.25, 20]);
      expect(res.changesPerSide).toBe(1);
      expect(res.totalChangesBothSides).toBe(2);
      expect(res.mode).toBe('add_only');
    });

    it('27.5kgと42.5kg（バー20kg）で5kgと2.5kgの着脱を提案する', () => {
      const res = calculateSupersetPlates(27.5, 42.5, 20, 'kg');
      expect(res.commonPlates).toEqual([2.5, 1.25]);
      expect(res.weight1.extraPlates).toEqual([]);
      expect(res.weight2.extraPlates).toEqual([5, 2.5]);
      expect(res.weight2.allPlates).toEqual([2.5, 1.25, 5, 2.5]);
      expect(res.changesPerSide).toBe(2);
      expect(res.totalChangesBothSides).toBe(4);
      expect(res.mode).toBe('add_only');
    });

    it('重量1の方が重くても入力順に関わらず各重量へ正しく割り当てる', () => {
      const res = calculateSupersetPlates(67.5, 27.5, 20, 'kg');
      expect(res.commonPlates).toEqual([2.5, 1.25]);
      expect(res.weight1.targetWeight).toBe(67.5);
      expect(res.weight1.extraPlates).toEqual([20]);
      expect(res.weight2.targetWeight).toBe(27.5);
      expect(res.weight2.extraPlates).toEqual([]);
      expect(res.changesPerSide).toBe(1);
      expect(res.mode).toBe('add_only');
    });

    it('入れ替えの方が総着脱枚数が少ない場合は入れ替え（swap）を提案する', () => {
      // 42.5kg (片側11.25) と 70kg (片側25):
      // 足し引きのみ: 11.25維持 + [10, 2.5, 1.25] (3枚)
      // 入れ替え: 10維持, 42.5は+1.25, 70は+15 (計2枚)
      const res = calculateSupersetPlates(42.5, 70, 20, 'kg');
      expect(res.commonPlates).toEqual([10]);
      expect(res.weight1.extraPlates).toEqual([1.25]);
      expect(res.weight2.extraPlates).toEqual([15]);
      expect(res.changesPerSide).toBe(2);
      expect(res.mode).toBe('swap');
    });

    it('同じ重量の場合は着脱0枚（same）を返す', () => {
      const res = calculateSupersetPlates(60, 60, 20, 'kg');
      expect(res.commonPlates).toEqual([20]);
      expect(res.weight1.extraPlates).toEqual([]);
      expect(res.weight2.extraPlates).toEqual([]);
      expect(res.changesPerSide).toBe(0);
      expect(res.totalChangesBothSides).toBe(0);
      expect(res.mode).toBe('same');
    });

    it('lbs単位でも正しく最小着脱組み合わせを算出する', () => {
      // バー45lbs: 95lbs (片側25lbs) と 185lbs (片側70lbs -> 25 + 45)
      const res = calculateSupersetPlates(95, 185, 45, 'lbs');
      expect(res.commonPlates).toEqual([25]);
      expect(res.weight1.extraPlates).toEqual([]);
      expect(res.weight2.extraPlates).toEqual([45]);
      expect(res.changesPerSide).toBe(1);
      expect(res.mode).toBe('add_only');
    });

    it('バー重量未満や端数の入力を安全に近似処理しフラグを立てる', () => {
      const res = calculateSupersetPlates(15, 28, 20, 'kg');
      expect(res.weight1.isBelowBar).toBe(true);
      expect(res.weight1.isExact).toBe(false);
      expect(res.weight1.actualWeight).toBe(20);
      expect(res.weight2.isBelowBar).toBe(false);
      expect(res.weight2.isExact).toBe(false);
      expect(res.weight2.actualWeight).toBe(27.5);
      expect(res.commonPlates).toEqual([]);
      expect(res.weight2.extraPlates).toEqual([2.5, 1.25]);
    });

    it('カスタムバー重量（10kg, 7kg）でも正しく計算する', () => {
      const res = calculateSupersetPlates(25, 45, 10, 'kg');
      // 25 -> 片側7.5 ([5, 2.5]), 45 -> 片側17.5 ([5, 2.5] + [10])
      expect(res.commonPlates).toEqual([5, 2.5]);
      expect(res.weight1.extraPlates).toEqual([]);
      expect(res.weight2.extraPlates).toEqual([10]);
      expect(res.changesPerSide).toBe(1);
    });
  });
});
