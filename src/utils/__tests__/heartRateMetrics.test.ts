import {
  EMPTY_HEART_RATE_ACCUMULATOR,
  addHeartRateSample,
  calculateRecoveryHeartRateDelta,
  finalizeSetHeartRateMetrics,
  formatRecoveryDelta,
  formatSetHeartRateInline,
  hasAnySetHeartRate,
  summarizeHeartRateAccumulator,
} from '../heartRateMetrics';

describe('heartRateMetrics', () => {
  test('accumulates valid bpm samples and computes avg/max/min', () => {
    let acc = { ...EMPTY_HEART_RATE_ACCUMULATOR };
    acc = addHeartRateSample(acc, 0);
    acc = addHeartRateSample(acc, -10);
    acc = addHeartRateSample(acc, 120);
    acc = addHeartRateSample(acc, 150);
    acc = addHeartRateSample(acc, 135);

    expect(acc.count).toBe(3);
    expect(summarizeHeartRateAccumulator(acc)).toEqual({
      avgHeartRate: 135,
      maxHeartRate: 150,
      minHeartRate: 120,
    });
  });

  test('returns nulls when accumulator is empty', () => {
    expect(summarizeHeartRateAccumulator(EMPTY_HEART_RATE_ACCUMULATOR)).toEqual({
      avgHeartRate: null,
      maxHeartRate: null,
      minHeartRate: null,
    });
  });

  test('computes recovery heart rate delta (end - start)', () => {
    expect(calculateRecoveryHeartRateDelta(155, 120)).toBe(35);
    expect(calculateRecoveryHeartRateDelta(110, 120)).toBe(-10);
    expect(calculateRecoveryHeartRateDelta(155, null)).toBeNull();
    expect(calculateRecoveryHeartRateDelta(null, 120)).toBeNull();
    expect(calculateRecoveryHeartRateDelta(0, 120)).toBeNull();
  });

  test('finalizes set metrics with recovery delta', () => {
    let acc = { ...EMPTY_HEART_RATE_ACCUMULATOR };
    acc = addHeartRateSample(acc, 120);
    acc = addHeartRateSample(acc, 145);
    acc = addHeartRateSample(acc, 160);

    expect(finalizeSetHeartRateMetrics(120, 155, acc)).toEqual({
      start_heart_rate: 120,
      end_heart_rate: 155,
      avg_heart_rate: 142,
      max_heart_rate: 160,
      min_heart_rate: 120,
      recovery_heart_rate_delta: 35,
    });
  });

  test('formats inline set heart rate summary cleanly', () => {
    const formatted = formatSetHeartRateInline(
      {
        start_heart_rate: 120,
        end_heart_rate: 155,
        avg_heart_rate: 142,
        max_heart_rate: 160,
        min_heart_rate: 118,
        recovery_heart_rate_delta: 35,
      },
      { avg: '平均', bpmUnit: 'bpm' }
    );
    expect(formatted).toBe('120→155 (+35) / 平均142 (118-160) bpm');
    expect(formatRecoveryDelta(35)).toBe('+35');
    expect(formatRecoveryDelta(-8)).toBe('-8');
    expect(formatSetHeartRateInline({})).toBe('');
    expect(hasAnySetHeartRate({})).toBe(false);
    expect(hasAnySetHeartRate({ end_heart_rate: 140 })).toBe(true);
  });

  test('handles partial heart rate data safely', () => {
    expect(
      formatSetHeartRateInline(
        { end_heart_rate: 148, avg_heart_rate: 140, max_heart_rate: 150 },
        { setEnd: '終了', avg: '平均', bpmUnit: 'bpm' }
      )
    ).toBe('終了 148 / 平均140 (max 150) bpm');
  });
});
