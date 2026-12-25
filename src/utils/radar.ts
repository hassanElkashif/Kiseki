import type { RadarAiringRecord, RadarBucket, RadarFilter, ShowEntry } from '../types';

export const RADAR_CACHE_KEY = 'kiseki_airing_radar_v2';
export const RADAR_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
export const RECENTLY_AIRED_WINDOW_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export interface RadarCacheMap {
  updatedAt: number;
  entries: Record<string, RadarAiringRecord>;
}

export interface ClassifiedRadarItem {
  show: ShowEntry;
  record: RadarAiringRecord;
  bucket: RadarBucket;
  isBehind: boolean;
  behindBy: number;
  displayEpisodeNumber?: number;
  countdownLabel: string;
}

export function loadRadarCache(): RadarCacheMap | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(RADAR_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RadarCacheMap;
    if (!parsed || typeof parsed.updatedAt !== 'number' || !parsed.entries) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveRadarCache(cache: RadarCacheMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(RADAR_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore quota errors
  }
}

export function isRadarCacheFresh(cache: RadarCacheMap | null, nowMs = Date.now()): boolean {
  if (!cache) return false;
  return nowMs - cache.updatedAt < RADAR_CACHE_TTL_MS;
}

export function isRadarEntryFresh(
  record: Pick<RadarAiringRecord, 'fetchedAt'> | undefined | null,
  nowMs = Date.now()
): boolean {
  if (!record || typeof record.fetchedAt !== 'number' || !Number.isFinite(record.fetchedAt)) {
    return false;
  }
  return nowMs - record.fetchedAt < RADAR_CACHE_TTL_MS;
}

export function hasRadarSourceId(show: ShowEntry): boolean {
  return Boolean(
    (show.kind === 'Anime' && show.anilistId) ||
      ((show.kind === 'K-Drama' || show.kind === 'C-Drama') && show.tmdbId)
  );
}

export function getShowsNeedingRadarRefresh(
  shows: ShowEntry[],
  entries: Record<string, RadarAiringRecord>,
  nowMs = Date.now()
): ShowEntry[] {
  return shows.filter(
    (show) =>
      (show.status === 'watching' || show.status === 'planned') &&
      hasRadarSourceId(show) &&
      !isRadarEntryFresh(entries[show.id], nowMs)
  );
}

export function parseTmdbAirDateToMs(dateStr?: string | null): number | undefined {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return undefined;
  const [y, m, d] = dateStr.split('-').map((n) => Number.parseInt(n, 10));
  const ms = new Date(y, m - 1, d, 18, 0, 0, 0).getTime();
  return Number.isFinite(ms) ? ms : undefined;
}

export function parseAniListFuzzyDateToMs(
  date?: { year: number | null; month: number | null; day: number | null } | null
): number | undefined {
  if (!date || !date.year || !date.month || !date.day) return undefined;
  const ms = new Date(date.year, date.month - 1, date.day, 18, 0, 0, 0).getTime();
  return Number.isFinite(ms) ? ms : undefined;
}

export function formatRadarCountdown(
  airingAtMs: number | undefined,
  nowMs = Date.now(),
  dateOnly = false
): string {
  if (!airingAtMs || !Number.isFinite(airingAtMs)) return 'TBA';

  const diffMs = airingAtMs - nowMs;
  if (diffMs <= 0) {
    const agoHours = Math.floor(Math.abs(diffMs) / (1000 * 60 * 60));
    if (agoHours < 24) return 'Aired today';
    const agoDays = Math.floor(agoHours / 24);
    return agoDays === 1 ? 'Aired yesterday' : `Aired ${agoDays}d ago`;
  }

  const targetDate = new Date(airingAtMs);
  const nowDate = new Date(nowMs);
  const startOfToday = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate()).getTime();
  const startOfTomorrow = startOfToday + 24 * 60 * 60 * 1000;
  const startOfDayAfter = startOfTomorrow + 24 * 60 * 60 * 1000;

  if (dateOnly) {
    if (airingAtMs >= startOfToday && airingAtMs < startOfTomorrow) return 'Today';
    if (airingAtMs >= startOfTomorrow && airingAtMs < startOfDayAfter) return 'Tomorrow';
    const days = Math.max(2, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
    if (days <= 7) {
      return targetDate.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
    }
    return targetDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  const totalMinutes = Math.floor(diffMs / (1000 * 60));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  const timeStr = `${String(targetDate.getHours()).padStart(2, '0')}:${String(
    targetDate.getMinutes()
  ).padStart(2, '0')}`;

  if (hours < 24) {
    if (hours === 0) return `in ${Math.max(1, minutes)}m`;
    return `in ${hours}h ${minutes}m`;
  }

  if (airingAtMs >= startOfTomorrow && airingAtMs < startOfDayAfter) {
    return `Tomorrow, ${timeStr}`;
  }

  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  if (days < 7) {
    return `in ${days}d ${remHours}h`;
  }

  return targetDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function isShowBehind(
  show: Pick<ShowEntry, 'episodesWatched'>,
  record: Pick<RadarAiringRecord, 'lastAiredEpisodeNumber' | 'nextEpisodeNumber'>
): { isBehind: boolean; behindBy: number; latestAired?: number } {
  const latestAired =
    typeof record.lastAiredEpisodeNumber === 'number' && record.lastAiredEpisodeNumber > 0
      ? record.lastAiredEpisodeNumber
      : typeof record.nextEpisodeNumber === 'number' && record.nextEpisodeNumber > 1
        ? record.nextEpisodeNumber - 1
        : undefined;

  if (!latestAired) return { isBehind: false, behindBy: 0 };
  const diff = latestAired - Math.max(0, show.episodesWatched);
  return {
    isBehind: diff > 0,
    behindBy: Math.max(0, diff),
    latestAired,
  };
}

export function isFinishedAiringStatus(status?: string | null): boolean {
  if (!status) return false;
  const normalized = status.trim().toUpperCase();
  return (
    normalized === 'FINISHED' ||
    normalized === 'ENDED' ||
    normalized === 'CANCELED' ||
    normalized === 'CANCELLED'
  );
}

export function hasAiredRecently(
  lastAiredAtMs: number | undefined | null,
  nowMs = Date.now(),
  windowMs = RECENTLY_AIRED_WINDOW_MS
): boolean {
  if (typeof lastAiredAtMs !== 'number' || !Number.isFinite(lastAiredAtMs)) return false;
  const ageMs = nowMs - lastAiredAtMs;
  // Allow up to 24h timezone skew forward
  return ageMs >= -24 * 60 * 60 * 1000 && ageMs <= windowMs;
}

export function isOngoingAiringStatus(
  record: Pick<RadarAiringRecord, 'status' | 'nextAiringAtMs'>,
  nowMs = Date.now()
): boolean {
  if (isFinishedAiringStatus(record.status)) return false;
  if (record.nextAiringAtMs && record.nextAiringAtMs > nowMs) return true;
  if (!record.status) return false;
  const normalized = record.status.trim().toUpperCase();
  return (
    normalized === 'RELEASING' ||
    normalized === 'RETURNING SERIES' ||
    normalized === 'IN PRODUCTION'
  );
}

export function classifyRadarItems(
  shows: ShowEntry[],
  entries: Record<string, RadarAiringRecord>,
  nowMs = Date.now(),
  filter: RadarFilter = 'all'
): Record<RadarBucket, ClassifiedRadarItem[]> {
  const buckets: Record<RadarBucket, ClassifiedRadarItem[]> = {
    today: [],
    week: [],
    upcoming: [],
    behind: [],
  };

  const dayMs = 24 * 60 * 60 * 1000;
  // Strictly exclude Completed, Dropped, and Paused shows from Radar entirely
  const eligible = shows.filter(
    (s) => s.status === 'watching' || s.status === 'planned'
  );

  for (const show of eligible) {
    if (filter === 'anime' && show.kind !== 'Anime') continue;
    if (filter === 'dramas' && show.kind !== 'K-Drama' && show.kind !== 'C-Drama') continue;

    const record = entries[show.id];
    if (!record) continue;

    const finished = isFinishedAiringStatus(record.status);
    const stillAiring = isOngoingAiringStatus(record, nowMs);
    const airedWithin30Days = hasAiredRecently(record.lastAiredAtMs, nowMs);
    const { isBehind, behindBy, latestAired } = isShowBehind(show, record);

    // "Recently Aired (Unwatched)" strictly requires:
    // - user status is Watching (never Backlog/Planning/Completed/Dropped/Paused)
    // - has unwatched aired episodes
    // - if finished/ended/canceled: last episode must have aired within the past 30 days
    // - otherwise: still airing OR last episode aired within the past 30 days
    const eligibleForBehind =
      show.status === 'watching' &&
      isBehind &&
      (finished ? airedWithin30Days : stillAiring || airedWithin30Days);

    if (filter === 'behind' && !eligibleForBehind) continue;

    if (
      eligibleForBehind &&
      (filter === 'behind' || !record.nextAiringAtMs || record.nextAiringAtMs - nowMs > dayMs)
    ) {
      buckets.behind.push({
        show,
        record,
        bucket: 'behind',
        isBehind: true,
        behindBy,
        displayEpisodeNumber: latestAired,
        countdownLabel:
          behindBy === 1 ? '1 ep waiting' : `${behindBy} eps waiting`,
      });
      if (filter === 'behind') continue;
    }

    // Upcoming schedule buckets only include non-finished shows with a future air date
    if (!finished && record.nextAiringAtMs && record.nextAiringAtMs > nowMs) {
      const diff = record.nextAiringAtMs - nowMs;
      const nowDate = new Date(nowMs);
      const endOfToday = new Date(
        nowDate.getFullYear(),
        nowDate.getMonth(),
        nowDate.getDate() + 1,
        0,
        0,
        0,
        0
      ).getTime();

      const bucket: RadarBucket =
        diff <= dayMs || record.nextAiringAtMs < endOfToday
          ? 'today'
          : diff <= 7 * dayMs
            ? 'week'
            : 'upcoming';

      buckets[bucket].push({
        show,
        record,
        bucket,
        isBehind: eligibleForBehind,
        behindBy,
        displayEpisodeNumber: record.nextEpisodeNumber,
        countdownLabel: formatRadarCountdown(
          record.nextAiringAtMs,
          nowMs,
          Boolean(record.nextAirDateOnly)
        ),
      });
    } else if (eligibleForBehind && !buckets.behind.some((item) => item.show.id === show.id)) {
      buckets.behind.push({
        show,
        record,
        bucket: 'behind',
        isBehind: true,
        behindBy,
        displayEpisodeNumber: latestAired,
        countdownLabel: behindBy === 1 ? '1 ep waiting' : `${behindBy} eps waiting`,
      });
    }
  }

  const sortByTime = (a: ClassifiedRadarItem, b: ClassifiedRadarItem) =>
    (a.record.nextAiringAtMs ?? Number.MAX_SAFE_INTEGER) -
    (b.record.nextAiringAtMs ?? Number.MAX_SAFE_INTEGER);

  buckets.today.sort(sortByTime);
  buckets.week.sort(sortByTime);
  buckets.upcoming.sort(sortByTime);
  buckets.behind.sort((a, b) => b.behindBy - a.behindBy);

  return buckets;
}
