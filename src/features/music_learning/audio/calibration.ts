const STORAGE_PREFIX = 'music-latency-offset-ms:';

export function latencyStorageKey(deviceId?: string): string {
  return `${STORAGE_PREFIX}${deviceId || 'default'}`;
}

export function loadLatencyOffset(deviceId?: string): number {
  try {
    const raw = localStorage.getItem(latencyStorageKey(deviceId));
    const value = raw ? Number(raw) : 0;
    return Number.isFinite(value) ? Math.max(-300, Math.min(300, value)) : 0;
  } catch {
    return 0;
  }
}

export function saveLatencyOffset(offsetMs: number, deviceId?: string): void {
  try {
    localStorage.setItem(latencyStorageKey(deviceId), String(Math.round(offsetMs)));
  } catch {
    // Storage can be unavailable in private browsing; calibration is best-effort.
  }
}
