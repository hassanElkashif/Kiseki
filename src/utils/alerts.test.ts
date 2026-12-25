import assert from 'node:assert/strict';
import test from 'node:test';
import type { RadarAiringRecord, ShowEntry } from '../types';
import {
  buildEpisodeAlertKey,
  computeUnreadAlerts,
  escapeIcsText,
  findDueDesktopNotifications,
  formatAiredAgoLabel,
  formatIcsUtcDateTime,
  generateAiringScheduleIcs,
  getBrowserNotificationPermission,
} from './alerts';

function makeShow(overrides: Partial<ShowEntry> = {}): ShowEntry {
  return {
    id: 'show-1',
    index: 1,
    title: 'Solo Leveling',
    originalTitle: '俺だけレベルアップな件',
    year: 2025,
    kind: 'Anime',
    studio: 'A-1 Pictures',
    episodesWatched: 5,
    totalEpisodes: 12,
    minutesPerEpisode: 24,
    status: 'watching',
    mood: 'neon-adrenaline',
    format: 'poster',
    anilistId: 151807,
    imdbId: 'tt21209876',
    quote: 'Arise.',
    reflection: '',
    traits: ['Action'],
    streaming: [],
    cast: [],
    rating: 8.5,
    lastUpdated: '2026-12-25',
    ...overrides,
  };
}

test('buildEpisodeAlertKey produces stable source-prefixed keys', () => {
  assert.equal(buildEpisodeAlertKey(makeShow(), 12), 'anilist:151807:ep12');
  assert.equal(
    buildEpisodeAlertKey(
      makeShow({ id: 'kd-1', kind: 'K-Drama', anilistId: undefined, tmdbId: 94605 }),
      4
    ),
    'tmdb:94605:ep4'
  );
  assert.equal(
    buildEpisodeAlertKey(
      makeShow({ id: 'custom-9', kind: 'Anime', anilistId: undefined, tmdbId: undefined }),
      2
    ),
    'local:custom-9:ep2'
  );
});

test('formatAiredAgoLabel formats recent elapsed times concisely', () => {
  const now = Date.UTC(2026, 11, 25, 12, 0, 0);
  assert.equal(formatAiredAgoLabel(now - 20_000, now), 'Just aired');
  assert.equal(formatAiredAgoLabel(now - 15 * 60_000, now), '15m ago');
  assert.equal(formatAiredAgoLabel(now - 5 * 3_600_000, now), '5h ago');
  assert.equal(formatAiredAgoLabel(now - 26 * 3_600_000, now), '1d ago');
  assert.equal(formatAiredAgoLabel(now - 4 * 86_400_000, now), '4d ago');
  assert.equal(formatAiredAgoLabel(undefined, now), 'Aired recently');
});

test('computeUnreadAlerts includes watching & ongoing planning, excludes dismissed and old finished shows', () => {
  const now = Date.UTC(2026, 11, 25, 12, 0, 0);
  const watchingLive = makeShow({ id: 'w-live', episodesWatched: 5, anilistId: 101 });
  const watchingDismissed = makeShow({ id: 'w-dis', episodesWatched: 3, anilistId: 102 });
  const planningLive = makeShow({
    id: 'p-live',
    status: 'planned',
    episodesWatched: 0,
    anilistId: 103,
  });
  const planningFinished = makeShow({
    id: 'p-fin',
    status: 'planned',
    episodesWatched: 0,
    anilistId: 104,
  });
  const watchingOldFinished = makeShow({
    id: 'w-old',
    status: 'watching',
    episodesWatched: 4,
    anilistId: 105,
  });
  const completedShow = makeShow({
    id: 'c-1',
    status: 'completed',
    episodesWatched: 12,
    anilistId: 106,
  });

  const entries: Record<string, RadarAiringRecord> = {
    'w-live': {
      showId: 'w-live',
      source: 'anilist',
      status: 'RELEASING',
      lastAiredEpisodeNumber: 6,
      lastAiredAtMs: now - 2 * 3_600_000,
      nextEpisodeNumber: 7,
      nextAiringAtMs: now + 5 * 86_400_000,
      fetchedAt: now,
    },
    'w-dis': {
      showId: 'w-dis',
      source: 'anilist',
      status: 'RELEASING',
      lastAiredEpisodeNumber: 4,
      lastAiredAtMs: now - 3 * 3_600_000,
      fetchedAt: now,
    },
    'p-live': {
      showId: 'p-live',
      source: 'anilist',
      status: 'RELEASING',
      nextEpisodeNumber: 2,
      nextAiringAtMs: now - 30 * 60_000, // Just crossed into past
      fetchedAt: now - 3_600_000,
    },
    'p-fin': {
      showId: 'p-fin',
      source: 'anilist',
      status: 'FINISHED',
      lastAiredEpisodeNumber: 12,
      lastAiredAtMs: now - 2 * 86_400_000,
      fetchedAt: now,
    },
    'w-old': {
      showId: 'w-old',
      source: 'anilist',
      status: 'FINISHED',
      lastAiredEpisodeNumber: 12,
      lastAiredAtMs: now - 60 * 86_400_000,
      fetchedAt: now,
    },
    'c-1': {
      showId: 'c-1',
      source: 'anilist',
      status: 'FINISHED',
      lastAiredEpisodeNumber: 12,
      lastAiredAtMs: now - 86_400_000,
      fetchedAt: now,
    },
  };

  const dismissed = new Set<string>(['anilist:102:ep4']);
  const alerts = computeUnreadAlerts(
    [watchingLive, watchingDismissed, planningLive, planningFinished, watchingOldFinished, completedShow],
    entries,
    dismissed,
    now
  );

  assert.deepEqual(
    alerts.map((a) => a.key),
    ['anilist:103:ep2', 'anilist:101:ep6']
  );
  assert.equal(alerts[0].episodeNumber, 2);
  assert.equal(alerts[0].airedAgoLabel, '30m ago');
  assert.equal(alerts[1].episodeNumber, 6);
});

test('findDueDesktopNotifications skips already-notified keys', () => {
  const now = Date.UTC(2026, 11, 25, 12, 0, 0);
  const show = makeShow({ id: 's-1', anilistId: 777, episodesWatched: 2 });
  const entries: Record<string, RadarAiringRecord> = {
    's-1': {
      showId: 's-1',
      source: 'anilist',
      status: 'RELEASING',
      nextEpisodeNumber: 3,
      nextAiringAtMs: now - 10_000,
      fetchedAt: now - 3_600_000,
    },
  };

  const first = findDueDesktopNotifications([show], entries, new Set(), now);
  assert.equal(first.length, 1);
  assert.equal(first[0].key, 'anilist:777:ep3');

  const second = findDueDesktopNotifications([show], entries, new Set(['anilist:777:ep3']), now);
  assert.equal(second.length, 0);
});

test('getBrowserNotificationPermission handles unsupported environments safely', () => {
  assert.equal(getBrowserNotificationPermission(), 'unsupported');
});

test('generateAiringScheduleIcs emits valid RFC 5545 VEVENTs with VALARM and Stremio links', () => {
  const now = Date.UTC(2026, 11, 25, 10, 0, 0);
  const upcomingMs = Date.UTC(2026, 11, 26, 15, 30, 0);
  const anime = makeShow({
    id: 'a-1',
    title: 'Frieren, Beyond: Journey',
    anilistId: 154587,
    imdbId: 'tt22248376',
    episodesWatched: 8,
    totalEpisodes: 28,
  });
  const finished = makeShow({
    id: 'a-2',
    title: 'Old Classic',
    anilistId: 1,
    status: 'watching',
  });
  const entries: Record<string, RadarAiringRecord> = {
    'a-1': {
      showId: 'a-1',
      source: 'anilist',
      status: 'RELEASING',
      nextEpisodeNumber: 9,
      nextAiringAtMs: upcomingMs,
      fetchedAt: now,
    },
    'a-2': {
      showId: 'a-2',
      source: 'anilist',
      status: 'FINISHED',
      nextEpisodeNumber: 10,
      nextAiringAtMs: upcomingMs,
      fetchedAt: now,
    },
  };

  const { ics, eventCount } = generateAiringScheduleIcs([anime, finished], entries, now);
  assert.equal(eventCount, 1);
  assert.ok(ics.includes('BEGIN:VCALENDAR\r\n'));
  assert.ok(ics.includes('VERSION:2.0\r\n'));
  assert.ok(ics.includes('BEGIN:VEVENT\r\n'));
  assert.ok(ics.includes(`DTSTART:${formatIcsUtcDateTime(upcomingMs)}\r\n`));
  assert.ok(ics.includes(`DTEND:${formatIcsUtcDateTime(upcomingMs + 30 * 60_000)}\r\n`));
  assert.ok(
    ics.includes(
      `SUMMARY:${escapeIcsText('[Kiseki] Frieren, Beyond: Journey - EP 9')}\r\n`
    )
  );
  const unfoldedIcs = ics.replace(/\r\n /g, '');
  assert.ok(ics.includes('TRIGGER:-PT10M\r\n'));
  assert.ok(unfoldedIcs.includes('stremio:///detail/series/tt22248376/tt22248376:1:9'));
  assert.ok(ics.includes('END:VCALENDAR\r\n'));

  const empty = generateAiringScheduleIcs([finished], entries, now);
  assert.equal(empty.eventCount, 0);
});
