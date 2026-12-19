import {
  EMPTY_SET_HEART_RATE_METRICS,
  type SetHeartRateMetrics,
} from './heartRateMetrics';

interface HeartRateSessionBridge {
  onRestFinished: () => void;
  consumeSetSummary: () => SetHeartRateMetrics;
}

let registeredBridge: HeartRateSessionBridge | null = null;

export function registerHeartRateSessionBridge(bridge: HeartRateSessionBridge): void {
  registeredBridge = bridge;
}

export function notifyRestFinishedForHeartRate(): void {
  try {
    registeredBridge?.onRestFinished();
  } catch {
    // ignore bridge errors to keep workout timers responsive
  }
}

export function consumeSetHeartRateForCompletion(): SetHeartRateMetrics {
  if (!registeredBridge) {
    return { ...EMPTY_SET_HEART_RATE_METRICS };
  }
  try {
    return registeredBridge.consumeSetSummary();
  } catch {
    return { ...EMPTY_SET_HEART_RATE_METRICS };
  }
}
