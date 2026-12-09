import { isBarbellEquipment, isTreadmillExercise, resolvePlateCalcTargetSet } from '../exerciseUtils';

describe('exerciseUtils', () => {
  describe('isTreadmillExercise', () => {
    it('トレッドミル種目を正しく判定する', () => {
      expect(isTreadmillExercise('トレッドミル')).toBe(true);
      expect(isTreadmillExercise('Treadmill')).toBe(true);
      expect(isTreadmillExercise('ベンチプレス')).toBe(false);
      expect(isTreadmillExercise(null)).toBe(false);
    });
  });

  describe('isBarbellEquipment', () => {
    it('バーベル器具のみ true を返す', () => {
      expect(isBarbellEquipment('バーベル')).toBe(true);
      expect(isBarbellEquipment('Barbell')).toBe(true);
      expect(isBarbellEquipment(' barbell ')).toBe(true);
      expect(isBarbellEquipment('ダンベル')).toBe(false);
      expect(isBarbellEquipment('EZバー')).toBe(false);
      expect(isBarbellEquipment('スミスマシン')).toBe(false);
      expect(isBarbellEquipment('自重')).toBe(false);
      expect(isBarbellEquipment(null)).toBe(false);
      expect(isBarbellEquipment(undefined)).toBe(false);
    });
  });

  describe('resolvePlateCalcTargetSet', () => {
    const benchPress = {
      id: 'ex-bench',
      sets: [
        { id: 'set-1', is_completed: true },
        { id: 'set-2', is_completed: false },
        { id: 'set-3', is_completed: false },
      ],
    };

    it('対象未選択時は該当種目の最初の未完了セットを返す', () => {
      expect(resolvePlateCalcTargetSet(benchPress, null)).toEqual({
        exId: 'ex-bench',
        setId: 'set-2',
      });
    });

    it('別種目が選択されている場合は該当種目の最初の未完了セットに切り替える', () => {
      expect(
        resolvePlateCalcTargetSet(benchPress, { exId: 'ex-squat', setId: 'squat-1' })
      ).toEqual({
        exId: 'ex-bench',
        setId: 'set-2',
      });
    });

    it('同一種目の未完了セットが選択されている場合はそのセットを維持する', () => {
      expect(
        resolvePlateCalcTargetSet(benchPress, { exId: 'ex-bench', setId: 'set-3' })
      ).toEqual({
        exId: 'ex-bench',
        setId: 'set-3',
      });
    });

    it('同一種目の完了済みセットが選択されていた場合は未完了セットへ移す', () => {
      expect(
        resolvePlateCalcTargetSet(benchPress, { exId: 'ex-bench', setId: 'set-1' })
      ).toEqual({
        exId: 'ex-bench',
        setId: 'set-2',
      });
    });

    it('全セット完了済みまたはセットが空の場合は null を返す', () => {
      const completedAll = {
        id: 'ex-bench',
        sets: [
          { id: 'set-1', is_completed: true },
          { id: 'set-2', is_completed: true },
        ],
      };
      expect(resolvePlateCalcTargetSet(completedAll, null)).toBeNull();
      expect(resolvePlateCalcTargetSet({ id: 'ex-empty', sets: [] }, null)).toBeNull();
    });
  });
});
