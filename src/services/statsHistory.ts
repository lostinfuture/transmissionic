export type StatsHistoryEntry = [number | null, number | null, number];

export interface StatsSample {
  dl: number;
  ul: number;
  ts: number;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const STATS_INTERVAL_MS = 5000;
export const STATS_HISTORY_DURATION_MS = 30 * 60 * 1000;
export const STATS_HISTORY_MAX_SAMPLES = Math.floor(
  STATS_HISTORY_DURATION_MS / STATS_INTERVAL_MS
);
export const STATS_STORAGE_PREFIX = "statsHistory:";

function toSpeedValue(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return null;
  }
  return value;
}

export function statsStorageKey(options?: Record<string, any> | null): string {
  const scheme = options && options.https ? "https" : "http";
  const host = String((options && options.host) || "localhost").trim().toLowerCase();
  const defaultPort = scheme === "https" ? 443 : 80;
  const rawPort =
    options && options.port !== undefined && options.port !== null && options.port !== ""
      ? String(options.port).trim()
      : String(defaultPort);
  const rawPath = String((options && options.path) || "/transmission/rpc").trim();
  const path = rawPath.startsWith("/") ? rawPath : `/${rawPath}`;
  return `${STATS_STORAGE_PREFIX}${scheme}://${host}:${rawPort}${path}`;
}

export function normalizeStatsHistory(
  entries: unknown,
  now = Date.now(),
  maxAgeMs = STATS_HISTORY_DURATION_MS,
  maxSamples = STATS_HISTORY_MAX_SAMPLES
): StatsHistoryEntry[] {
  if (!Array.isArray(entries)) return [];
  const minTs = now - maxAgeMs;
  const maxTs = now + STATS_INTERVAL_MS;
  const cleaned: StatsHistoryEntry[] = [];

  for (const item of entries) {
    if (!Array.isArray(item) || item.length < 3) continue;
    const ts = Number(item[2]);
    if (!Number.isFinite(ts) || ts < minTs || ts > maxTs) continue;
    cleaned.push([toSpeedValue(item[0]), toSpeedValue(item[1]), ts]);
  }

  cleaned.sort((a, b) => a[2] - b[2]);
  return cleaned.length > maxSamples ? cleaned.slice(-maxSamples) : cleaned;
}

export function appendStatsSample(
  entries: unknown,
  downloadSpeed: number | null,
  uploadSpeed: number | null,
  now = Date.now()
): StatsHistoryEntry[] {
  const list = Array.isArray(entries) ? [...entries] : [];
  list.push([toSpeedValue(downloadSpeed), toSpeedValue(uploadSpeed), now]);
  return normalizeStatsHistory(list, now);
}

export function loadStatsHistory(
  storage: StorageLike | null | undefined,
  key: string,
  now = Date.now()
): StatsHistoryEntry[] {
  if (!storage || !key) return [];
  try {
    const raw = storage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return normalizeStatsHistory(parsed, now);
  } catch {
    return [];
  }
}

export function saveStatsHistory(
  storage: StorageLike | null | undefined,
  key: string,
  entries: StatsHistoryEntry[]
): void {
  if (!storage || !key) return;
  try {
    storage.setItem(key, JSON.stringify(entries));
  } catch {
    // Ignore storage quota or privacy mode errors.
  }
}

export function buildGraphSamples(
  entries: unknown,
  now = Date.now(),
  sampleCount = STATS_HISTORY_MAX_SAMPLES,
  intervalMs = STATS_INTERVAL_MS
): StatsSample[] {
  const normalized = normalizeStatsHistory(
    entries,
    now,
    (sampleCount - 1) * intervalMs + intervalMs,
    sampleCount
  );
  const endTs =
    normalized.length > 0 ? Math.max(now, normalized[normalized.length - 1][2]) : now;
  const startTs = endTs - (sampleCount - 1) * intervalMs;

  const result: StatsSample[] = Array.from({ length: sampleCount }, (_, i) => ({
    dl: 0,
    ul: 0,
    ts: startTs + i * intervalMs,
  }));

  for (const [dl, ul, ts] of normalized) {
    const idx = Math.round((ts - startTs) / intervalMs);
    if (idx >= 0 && idx < sampleCount) {
      result[idx] = {
        dl: dl ?? 0,
        ul: ul ?? 0,
        ts,
      };
    }
  }

  return result;
}
