import type { RadarAiringRecord, ShowEntry } from '../types';
import { hasAiredRecently, isFinishedAiringStatus, isOngoingAiringStatus } from './radar';
import { buildStremioUrl, isValidImdbId } from './settings';

export const DISMISSED_ALERTS_STORAGE_KEY = 'kiseki_dismissed_alerts_v1';
export const NOTIFIED_ALERTS_STORAGE_KEY = 'kiseki_notified_alerts_v1';
export const ICS_FILENAME = 'kiseki-airing-schedule.ics';

export type BrowserNotificationPermission =
  | 'granted'
  | 'denied'
  | 'default'
  | 'unsupported';

export interface UnreadAlertItem {
  key: string;
  show: ShowEntry;
  record: RadarAiringRecord;
  episodeNumber: number;
  airedAtMs?: number;
  airedAgoLabel: string;
}

export interface DueNotificationItem {
  key: string;
  show: ShowEntry;
  episodeNumber: number;
  airedAtMs?: number;
}

export function buildEpisodeAlertKey(
  show: Pick<ShowEntry, 'id' | 'kind' | 'anilistId' | 'tmdbId'>,
  episode: number
): string {
  const safeEp = Math.max(1, Math.floor(episode));
  if (show.kind === 'Anime' && show.anilistId) {
    return `anilist:${show.anilistId}:ep${safeEp}`;
  }
  if ((show.kind === 'K-Drama' || show.kind === 'C-Drama') && show.tmdbId) {
    return `tmdb:${show.tmdbId}:ep${safeEp}`;
  }
  return `local:${show.id}:ep${safeEp}`;
}

export function loadStringSet(storageKey: string): Set<string> {
  if (typeof window === 'undefined') return new Set<string>();
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return new Set<string>();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set<string>();
    return new Set(parsed.filter((item): item is string => typeof item === 'string'));
  } catch {
    return new Set<string>();
  }
}

export function saveStringSet(storageKey: string, values: Set<string>): void {
  if (typeof window === 'undefined') return;
  try {
    const trimmed = Array.from(values).slice(-500);
    window.localStorage.setItem(storageKey, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors
  }
}

export function getBrowserNotificationPermission(): BrowserNotificationPermission {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  try {
    const perm = Notification.permission;
    if (perm === 'granted' || perm === 'denied' || perm === 'default') {
      return perm;
    }
    return 'unsupported';
  } catch {
    return 'unsupported';
  }
}

export function formatAiredAgoLabel(airedAtMs?: number, nowMs = Date.now()): string {
  if (typeof airedAtMs !== 'number' || !Number.isFinite(airedAtMs)) {
    return 'Aired recently';
  }
  const diffMs = nowMs - airedAtMs;
  if (diffMs < 60 * 1000) return 'Just aired';
  const totalMinutes = Math.floor(diffMs / (60 * 1000));
  if (totalMinutes < 60) return `${totalMinutes}m ago`;
  const totalHours = Math.floor(totalMinutes / 60);
  if (totalHours < 24) return `${totalHours}h ago`;
  const totalDays = Math.floor(totalHours / 24);
  if (totalDays === 1) return '1d ago';
  return `${totalDays}d ago`;
}

export function getLatestAiredFromRecord(
  record: Pick<
    RadarAiringRecord,
    'lastAiredEpisodeNumber' | 'lastAiredAtMs' | 'nextEpisodeNumber' | 'nextAiringAtMs'
  >,
  nowMs = Date.now()
): { episodeNumber?: number; airedAtMs?: number; crossedFromUpcoming: boolean } {
  const nextCrossed =
    typeof record.nextEpisodeNumber === 'number' &&
    record.nextEpisodeNumber > 0 &&
    typeof record.nextAiringAtMs === 'number' &&
    Number.isFinite(record.nextAiringAtMs) &&
    record.nextAiringAtMs <= nowMs;

  if (nextCrossed) {
    const bestEp = Math.max(record.lastAiredEpisodeNumber ?? 0, record.nextEpisodeNumber!);
    return {
      episodeNumber: bestEp,
      airedAtMs: record.nextAiringAtMs,
      crossedFromUpcoming: true,
    };
  }

  if (typeof record.lastAiredEpisodeNumber === 'number' && record.lastAiredEpisodeNumber > 0) {
    return {
      episodeNumber: record.lastAiredEpisodeNumber,
      airedAtMs: record.lastAiredAtMs,
      crossedFromUpcoming: false,
    };
  }

  if (typeof record.nextEpisodeNumber === 'number' && record.nextEpisodeNumber > 1) {
    return {
      episodeNumber: record.nextEpisodeNumber - 1,
      airedAtMs: record.lastAiredAtMs,
      crossedFromUpcoming: false,
    };
  }

  return { episodeNumber: undefined, airedAtMs: undefined, crossedFromUpcoming: false };
}

function isEligibleForAlert(
  show: ShowEntry,
  record: RadarAiringRecord,
  nowMs: number,
  crossedFromUpcoming: boolean
): boolean {
  const finished = isFinishedAiringStatus(record.status);
  const stillAiring = isOngoingAiringStatus(record, nowMs);

  if (show.status === 'planned') {
    // Only Planning shows that are currently airing
    return !finished && (stillAiring || crossedFromUpcoming);
  }

  if (show.status === 'watching') {
    if (crossedFromUpcoming) return true;
    const airedWithin30Days = hasAiredRecently(record.lastAiredAtMs, nowMs);
    return finished ? airedWithin30Days : stillAiring || airedWithin30Days;
  }

  return false;
}

export function computeUnreadAlerts(
  shows: ShowEntry[],
  radarEntries: Record<string, RadarAiringRecord>,
  dismissedKeys: Set<string>,
  nowMs = Date.now()
): UnreadAlertItem[] {
  const items: UnreadAlertItem[] = [];

  for (const show of shows) {
    const record = radarEntries[show.id];
    if (!record) continue;

    const { episodeNumber, airedAtMs, crossedFromUpcoming } = getLatestAiredFromRecord(
      record,
      nowMs
    );
    if (!episodeNumber || episodeNumber <= Math.max(0, show.episodesWatched)) continue;
    if (!isEligibleForAlert(show, record, nowMs, crossedFromUpcoming)) continue;

    const key = buildEpisodeAlertKey(show, episodeNumber);
    if (dismissedKeys.has(key)) continue;

    items.push({
      key,
      show,
      record,
      episodeNumber,
      airedAtMs,
      airedAgoLabel: formatAiredAgoLabel(airedAtMs, nowMs),
    });
  }

  items.sort((a, b) => (b.airedAtMs ?? 0) - (a.airedAtMs ?? 0));
  return items;
}

export function findDueDesktopNotifications(
  shows: ShowEntry[],
  radarEntries: Record<string, RadarAiringRecord>,
  notifiedKeys: Set<string>,
  nowMs = Date.now()
): DueNotificationItem[] {
  const unread = computeUnreadAlerts(shows, radarEntries, notifiedKeys, nowMs);
  return unread.map((item) => ({
    key: item.key,
    show: item.show,
    episodeNumber: item.episodeNumber,
    airedAtMs: item.airedAtMs,
  }));
}

export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

export function formatIcsUtcDateTime(ms: number): string {
  const d = new Date(ms);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  const hours = String(d.getUTCHours()).padStart(2, '0');
  const minutes = String(d.getUTCMinutes()).padStart(2, '0');
  const seconds = String(d.getUTCSeconds()).padStart(2, '0');
  return `${year}${month}${day}T${hours}${minutes}${seconds}Z`;
}

export function foldIcsLine(line: string): string {
  if (line.length <= 75) return line;
  const chunks: string[] = [];
  chunks.push(line.slice(0, 75));
  let offset = 75;
  while (offset < line.length) {
    chunks.push(` ${line.slice(offset, offset + 74)}`);
    offset += 74;
  }
  return chunks.join('\r\n');
}

export function generateAiringScheduleIcs(
  shows: ShowEntry[],
  radarEntries: Record<string, RadarAiringRecord>,
  nowMs = Date.now()
): { ics: string; eventCount: number } {
  const dtStamp = formatIcsUtcDateTime(nowMs);
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Kiseki//Airing Radar//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Kiseki Airing Schedule',
  ];

  const upcomingEvents: {
    show: ShowEntry;
    episode: number;
    startMs: number;
    source: string;
    sourceId: string | number;
  }[] = [];

  for (const show of shows) {
    if (show.status !== 'watching' && show.status !== 'planned') continue;
    const record = radarEntries[show.id];
    if (!record) continue;
    if (isFinishedAiringStatus(record.status)) continue;
    if (typeof record.nextAiringAtMs !== 'number' || !Number.isFinite(record.nextAiringAtMs)) {
      continue;
    }
    if (record.nextAiringAtMs <= nowMs) continue;

    const episode =
      typeof record.nextEpisodeNumber === 'number' && record.nextEpisodeNumber > 0
        ? Math.floor(record.nextEpisodeNumber)
        : Math.max(1, Math.floor(show.episodesWatched) + 1);

    const source =
      show.kind === 'Anime' && show.anilistId
        ? 'anilist'
        : (show.kind === 'K-Drama' || show.kind === 'C-Drama') && show.tmdbId
          ? 'tmdb'
          : 'local';
    const sourceId =
      source === 'anilist' ? show.anilistId! : source === 'tmdb' ? show.tmdbId! : show.id;

    upcomingEvents.push({
      show,
      episode,
      startMs: record.nextAiringAtMs,
      source,
      sourceId,
    });
  }

  upcomingEvents.sort((a, b) => a.startMs - b.startMs);

  for (const ev of upcomingEvents) {
    const endMs = ev.startMs + 30 * 60 * 1000;
    const summary = `[Kiseki] ${ev.show.title} - EP ${ev.episode}`;
    const descLines = ['New episode airing. Open Kiseki to track or launch.'];
    if (isValidImdbId(ev.show.imdbId)) {
      descLines.push(`Stremio: ${buildStremioUrl(ev.show)}`);
    }
    const description = descLines.join('\n');
    const uid = `kiseki-${ev.source}-${ev.sourceId}-ep${ev.episode}@kiseki.app`;

    lines.push(
      'BEGIN:VEVENT',
      foldIcsLine(`UID:${uid}`),
      `DTSTAMP:${dtStamp}`,
      `DTSTART:${formatIcsUtcDateTime(ev.startMs)}`,
      `DTEND:${formatIcsUtcDateTime(endMs)}`,
      foldIcsLine(`SUMMARY:${escapeIcsText(summary)}`),
      foldIcsLine(`DESCRIPTION:${escapeIcsText(description)}`),
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      foldIcsLine(`DESCRIPTION:${escapeIcsText(`${summary} airs in 10 minutes`)}`),
      'TRIGGER:-PT10M',
      'END:VALARM',
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR');
  return {
    ics: `${lines.join('\r\n')}\r\n`,
    eventCount: upcomingEvents.length,
  };
}

export function downloadIcsFile(icsContent: string, filename = ICS_FILENAME): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
