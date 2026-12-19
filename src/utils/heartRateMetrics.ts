export interface HeartRateAccumulator {
  count: number;
  sum: number;
  max: number;
  min: number | null;
}

export interface HeartRateSessionSummary {
  avgHeartRate: number | null;
  maxHeartRate: number | null;
  minHeartRate: number | null;
}

export interface SetHeartRateMetrics {
  start_heart_rate: number | null;
  end_heart_rate: number | null;
  avg_heart_rate: number | null;
  max_heart_rate: number | null;
  min_heart_rate: number | null;
  recovery_heart_rate_delta: number | null;
}

export const EMPTY_HEART_RATE_ACCUMULATOR: HeartRateAccumulator = {
  count: 0,
  sum: 0,
  max: 0,
  min: null,
};

export const EMPTY_SET_HEART_RATE_METRICS: SetHeartRateMetrics = {
  start_heart_rate: null,
  end_heart_rate: null,
  avg_heart_rate: null,
  max_heart_rate: null,
  min_heart_rate: null,
  recovery_heart_rate_delta: null,
};

export function isValidBpm(bpm: number | null | undefined): bpm is number {
  return typeof bpm === 'number' && Number.isFinite(bpm) && bpm > 0;
}

export function addHeartRateSample(
  acc: HeartRateAccumulator,
  bpm: number
): HeartRateAccumulator {
  if (!isValidBpm(bpm)) return acc;
  return {
    count: acc.count + 1,
    sum: acc.sum + bpm,
    max: Math.max(acc.max, bpm),
    min: acc.min === null ? bpm : Math.min(acc.min, bpm),
  };
}

export function summarizeHeartRateAccumulator(
  acc: HeartRateAccumulator
): HeartRateSessionSummary {
  if (acc.count <= 0) {
    return {
      avgHeartRate: null,
      maxHeartRate: null,
      minHeartRate: null,
    };
  }
  return {
    avgHeartRate: Math.round(acc.sum / acc.count),
    maxHeartRate: acc.max > 0 ? acc.max : null,
    minHeartRate: isValidBpm(acc.min) ? acc.min : null,
  };
}

/**
 * 回復幅（セット終了時 - 休憩終了/再開時）を計算する。
 * いずれか一方が未取得・0以下の場合は null を返す。
 */
export function calculateRecoveryHeartRateDelta(
  endHeartRate: number | null | undefined,
  startHeartRate: number | null | undefined
): number | null {
  if (!isValidBpm(endHeartRate) || !isValidBpm(startHeartRate)) {
    return null;
  }
  return Math.round(endHeartRate - startHeartRate);
}

export function finalizeSetHeartRateMetrics(
  restEndBpm: number | null | undefined,
  setEndBpm: number | null | undefined,
  acc: HeartRateAccumulator
): SetHeartRateMetrics {
  const start = isValidBpm(restEndBpm) ? Math.round(restEndBpm) : null;
  const end = isValidBpm(setEndBpm) ? Math.round(setEndBpm) : null;
  const summary = summarizeHeartRateAccumulator(acc);
  const recoveryDelta = calculateRecoveryHeartRateDelta(end, start);

  return {
    start_heart_rate: start,
    end_heart_rate: end,
    avg_heart_rate: summary.avgHeartRate,
    max_heart_rate: summary.maxHeartRate,
    min_heart_rate: summary.minHeartRate,
    recovery_heart_rate_delta: recoveryDelta,
  };
}

export function hasAnySetHeartRate(
  set: Partial<SetHeartRateMetrics> | null | undefined
): boolean {
  if (!set) return false;
  return (
    isValidBpm(set.start_heart_rate) ||
    isValidBpm(set.end_heart_rate) ||
    isValidBpm(set.avg_heart_rate) ||
    isValidBpm(set.max_heart_rate) ||
    isValidBpm(set.min_heart_rate)
  );
}

export function formatRecoveryDelta(delta: number | null | undefined): string {
  if (typeof delta !== 'number' || !Number.isFinite(delta)) return '';
  if (delta > 0) return `+${delta}`;
  return `${delta}`;
}

export interface SetHeartRateLabels {
  restEnd?: string;
  setEnd?: string;
  avg?: string;
  bpmUnit?: string;
}

/**
 * セット別心拍指標を1行のコンパクト文字列に整形する。
 * 例: "120→155 (+35) / 平均142 (118-158) bpm"
 */
export function formatSetHeartRateInline(
  set: Partial<SetHeartRateMetrics> | null | undefined,
  labels: SetHeartRateLabels = {}
): string {
  if (!set || !hasAnySetHeartRate(set)) return '';

  const parts: string[] = [];
  const start = isValidBpm(set.start_heart_rate) ? set.start_heart_rate : null;
  const end = isValidBpm(set.end_heart_rate) ? set.end_heart_rate : null;
  const avg = isValidBpm(set.avg_heart_rate) ? set.avg_heart_rate : null;
  const min = isValidBpm(set.min_heart_rate) ? set.min_heart_rate : null;
  const max = isValidBpm(set.max_heart_rate) ? set.max_heart_rate : null;
  const delta =
    typeof set.recovery_heart_rate_delta === 'number' &&
    Number.isFinite(set.recovery_heart_rate_delta)
      ? set.recovery_heart_rate_delta
      : calculateRecoveryHeartRateDelta(end, start);

  if (start !== null && end !== null) {
    const deltaStr = delta !== null ? ` (${formatRecoveryDelta(delta)})` : '';
    parts.push(`${start}→${end}${deltaStr}`);
  } else if (start !== null) {
    parts.push(`${labels.restEnd ?? '再開'} ${start}`);
  } else if (end !== null) {
    parts.push(`${labels.setEnd ?? '終了'} ${end}`);
  }

  const statParts: string[] = [];
  if (avg !== null) {
    statParts.push(`${labels.avg ?? '平均'}${avg}`);
  }
  if (min !== null && max !== null) {
    statParts.push(`(${min}-${max})`);
  } else if (max !== null) {
    statParts.push(`(max ${max})`);
  } else if (min !== null) {
    statParts.push(`(min ${min})`);
  }
  if (statParts.length > 0) {
    parts.push(statParts.join(' '));
  }

  if (parts.length === 0) return '';
  const unit = labels.bpmUnit ? ` ${labels.bpmUnit}` : '';
  return `${parts.join(' / ')}${unit}`;
}
