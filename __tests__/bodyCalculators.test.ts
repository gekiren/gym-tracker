import { BodyCompositionLog } from '../src/types/bodyComposition';
import {
  calculateNavyBodyFat,
  extractBodyMetricValue,
} from '../src/utils/bodyCalculators';

const makeLog = (overrides: Partial<BodyCompositionLog> = {}): BodyCompositionLog => ({
  id: 1,
  date: '2026-12-13',
  weight: 70,
  body_fat_rate: 15,
  muscle_mass: 32,
  lbm: 59.5,
  height: 175,
  neck: 38,
  waist: 80,
  hip: null,
  wrist: 17,
  ankle: 22,
  gender: 'male',
  source: 'navy_calc',
  memo: null,
  created_at: 1700000000000,
  ...overrides,
});

describe('bodyCalculators - Navy method & history cm extraction', () => {
  it('米海軍式計算が男性・女性の体脂肪率を正しく算出する', () => {
    const maleRes = calculateNavyBodyFat({
      gender: 'male',
      height: 175,
      neck: 38,
      waist: 80,
      weight: 70,
    });
    expect(maleRes).not.toBeNull();
    expect(maleRes!.bodyFatRate).toBeGreaterThan(5);
    expect(maleRes!.bodyFatRate).toBeLessThan(30);

    const femaleRes = calculateNavyBodyFat({
      gender: 'female',
      height: 162,
      neck: 32,
      waist: 68,
      hip: 92,
      weight: 54,
    });
    expect(femaleRes).not.toBeNull();
    expect(femaleRes!.bodyFatRate).toBeGreaterThan(10);
    expect(femaleRes!.bodyFatRate).toBeLessThan(35);
  });

  it('extractBodyMetricValue が waist / neck / hip (cm) を正しく抽出し 0・null を除外する', () => {
    const log = makeLog({ waist: 79.4, neck: 38.2, hip: 91.5 });

    expect(extractBodyMetricValue(log, 'waist')).toEqual({ value: 79.4, subValue: 38.2 });
    expect(extractBodyMetricValue(log, 'neck')).toEqual({ value: 38.2, subValue: 79.4 });
    expect(extractBodyMetricValue(log, 'hip')).toEqual({ value: 91.5, subValue: 79.4 });

    const emptyCm = makeLog({ waist: null, neck: 0, hip: null });
    expect(extractBodyMetricValue(emptyCm, 'waist')).toEqual({ value: null, subValue: 0 });
    expect(extractBodyMetricValue(emptyCm, 'neck')).toEqual({ value: null, subValue: 0 });
    expect(extractBodyMetricValue(emptyCm, 'hip')).toEqual({ value: null, subValue: 0 });
  });

  it('extractBodyMetricValue が既存指標 (weight, body_fat_rate, macho_score) も正しく抽出する', () => {
    const log = makeLog({ height: null, weight: 72, body_fat_rate: 14 });
    expect(extractBodyMetricValue(log, 'weight')).toEqual({ value: 72, subValue: 14 });
    expect(extractBodyMetricValue(log, 'body_fat_rate')).toEqual({ value: 14, subValue: 72 });
    const ms = extractBodyMetricValue(log, 'macho_score', 175);
    expect(ms.value).not.toBeNull();
    expect(ms.value!).toBeGreaterThan(18);
  });
});
