import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCustomWatchUrl,
  buildStremioUrl,
  buildStremioWebUrl,
  buildYoutubeEmbedUrl,
  sanitizeExternalUrl,
} from './settings';
import {
  convertSrtToVtt,
  formatPlayerTime,
  isHlsUrl,
  validateDirectVideoUrl,
} from './player';
import {
  buildAniListOAuthUrl,
  extractAccessTokenFromHash,
  extractOAuthCallbackFromHash,
  generateOAuthState,
  isAniListAuthExpired,
  mapWatchStatusToAniList,
  validateOAuthState,
} from './anilistAuth';
import {
  classifyRadarItems,
  formatRadarCountdown,
  getShowsNeedingRadarRefresh,
  isRadarCacheFresh,
  isRadarEntryFresh,
  RADAR_CACHE_TTL_MS,
} from './radar';
import { INITIAL_SHOWS } from '../data/seed';
import type { RadarAiringRecord } from '../types';

test('settings URL builders validate schemes and support Stremio & custom templates', () => {
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeExternalUrl('data:text/html,<script>x</script>'), null);
  assert.equal(sanitizeExternalUrl('https://example.com/ok'), 'https://example.com/ok');

  // Next-episode deep links (default season 1)
  assert.equal(
    buildStremioUrl({
      title: 'Monster',
      imdbId: 'tt0434706',
      mediaType: 'tv',
      episodesWatched: 41,
      totalEpisodes: 74,
      status: 'watching',
    }),
    'stremio:///detail/series/tt0434706/tt0434706:1:42'
  );
  assert.equal(
    buildStremioWebUrl({
      title: 'Monster',
      imdbId: 'tt0434706',
      mediaType: 'tv',
      episodesWatched: 41,
      totalEpisodes: 74,
      status: 'watching',
    }),
    'https://web.stremio.com/#/detail/series/tt0434706/tt0434706:1:42'
  );
  // Explicit season support
  assert.equal(
    buildStremioUrl({
      title: 'Show',
      imdbId: 'tt1234567',
      mediaType: 'tv',
      episodesWatched: 3,
      totalEpisodes: 12,
      status: 'watching',
      season: 2,
    }),
    'stremio:///detail/series/tt1234567/tt1234567:2:4'
  );
  // Completed or no next episode falls back to series detail link
  assert.equal(
    buildStremioUrl({
      title: 'Monster',
      imdbId: 'tt0434706',
      mediaType: 'tv',
      episodesWatched: 41,
      totalEpisodes: 74,
      status: 'completed',
    }),
    'stremio:///detail/series/tt0434706'
  );
  assert.equal(
    buildStremioWebUrl({
      title: 'Frieren',
      imdbId: 'tt22248376',
      mediaType: 'tv',
      episodesWatched: 28,
      totalEpisodes: 28,
      status: 'watching',
    }),
    'https://web.stremio.com/#/detail/series/tt22248376'
  );
  // Series without progress metadata falls back to series detail link
  assert.equal(
    buildStremioUrl({ title: 'Monster', imdbId: 'tt0434706', mediaType: 'tv' }),
    'stremio:///detail/series/tt0434706'
  );
  // Movies stay on movie detail path
  assert.equal(
    buildStremioUrl({ title: 'Your Name', imdbId: 'tt5311514', mediaType: 'movie' }),
    'stremio:///detail/movie/tt5311514'
  );
  assert.equal(
    buildStremioWebUrl({ title: 'Your Name', imdbId: 'tt5311514', mediaType: 'movie' }),
    'https://web.stremio.com/#/detail/movie/tt5311514'
  );
  // Invalid/missing IMDb ID falls back to search
  assert.equal(
    buildStremioUrl({ title: 'Chainsaw Man', imdbId: 'bad-id' }),
    'stremio:///search?search=Chainsaw%20Man'
  );
  assert.equal(
    buildStremioWebUrl({ title: 'Chainsaw Man', imdbId: 'bad-id' }),
    'https://web.stremio.com/#/search?search=Chainsaw%20Man'
  );

  assert.equal(
    buildCustomWatchUrl('https://tracker.example/watch?q={title}&ep={episode}&id={imdb_id}', {
      title: 'Monster',
      episodesWatched: 41,
      totalEpisodes: 74,
      imdbId: 'tt0434706',
    }),
    'https://tracker.example/watch?q=Monster&ep=42&id=tt0434706'
  );
  assert.equal(
    buildCustomWatchUrl('javascript:alert({title})', {
      title: 'Monster',
      episodesWatched: 1,
      totalEpisodes: 10,
    }),
    null
  );

  assert.equal(
    buildYoutubeEmbedUrl('dQw4w9WgXcQ'),
    'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0'
  );
  assert.equal(buildYoutubeEmbedUrl('bad/key?x=1'), null);
});

test('player helpers convert SRT to VTT, detect HLS, validate direct URLs, and format time', () => {
  const srt = '\uFEFF1\r\n00:01:02,345 --> 00:01:05,678\r\nHello world!\r\n';
  const vtt = convertSrtToVtt(srt);
  assert.ok(vtt.startsWith('WEBVTT\n\n'));
  assert.ok(vtt.includes('00:01:02.345 --> 00:01:05.678'));

  assert.equal(isHlsUrl('https://cdn.example.com/master.m3u8?token=abc'), true);
  assert.equal(isHlsUrl('https://cdn.example.com/video.mp4'), false);
  assert.equal(validateDirectVideoUrl('javascript:void(0)'), null);
  assert.equal(formatPlayerTime(65), '01:05');
  assert.equal(formatPlayerTime(3661), '1:01:01');
});

test('anilistAuth helpers build OAuth URL, validate CSRF state, parse expires_in, and map all 5 statuses', () => {
  assert.equal(
    buildAniListOAuthUrl('12345'),
    'https://anilist.co/api/v2/oauth/authorize?client_id=12345&response_type=token'
  );
  assert.equal(
    buildAniListOAuthUrl('12345', 'nonce-abc'),
    'https://anilist.co/api/v2/oauth/authorize?client_id=12345&response_type=token&state=nonce-abc'
  );
  assert.equal(buildAniListOAuthUrl('not-a-number'), null);

  const nonce = generateOAuthState();
  assert.ok(nonce.length >= 16);
  assert.equal(validateOAuthState(nonce, nonce), true);
  assert.equal(validateOAuthState(nonce, 'wrong-state'), false);
  assert.equal(validateOAuthState(null, nonce), false);
  assert.equal(validateOAuthState(nonce, null), false);

  const now = 1_700_000_000_000;
  const cb = extractOAuthCallbackFromHash(
    '#access_token=abcdefghijklmnop&token_type=Bearer&expires_in=3600&state=nonce-abc',
    now
  );
  assert.deepEqual(cb, {
    token: 'abcdefghijklmnop',
    state: 'nonce-abc',
    expiresInSeconds: 3600,
    expiresAt: now + 3_600_000,
  });

  assert.equal(isAniListAuthExpired({ expiresAt: now + 10_000 }, now), false);
  assert.equal(isAniListAuthExpired({ expiresAt: now - 1 }, now), true);
  assert.equal(isAniListAuthExpired({ expiresAt: undefined }, now), false);

  assert.equal(
    extractAccessTokenFromHash('#access_token=abcdefghijklmnop&token_type=Bearer'),
    'abcdefghijklmnop'
  );
  assert.equal(extractAccessTokenFromHash('#error=access_denied'), null);

  assert.equal(mapWatchStatusToAniList('watching'), 'CURRENT');
  assert.equal(mapWatchStatusToAniList('completed'), 'COMPLETED');
  assert.equal(mapWatchStatusToAniList('planned'), 'PLANNING');
  assert.equal(mapWatchStatusToAniList('paused'), 'PAUSED');
  assert.equal(mapWatchStatusToAniList('dropped'), 'DROPPED');
});

test('radar helpers check 6h TTL, format countdowns, and group into Today/Week/Upcoming/Behind', () => {
  const now = new Date('2026-12-24T12:00:00Z').getTime();
  assert.equal(
    isRadarCacheFresh({ updatedAt: now - RADAR_CACHE_TTL_MS + 1000, entries: {} }, now),
    true
  );
  assert.equal(
    isRadarCacheFresh({ updatedAt: now - RADAR_CACHE_TTL_MS - 1000, entries: {} }, now),
    false
  );
  assert.equal(
    formatRadarCountdown(now + 4 * 60 * 60 * 1000 + 22 * 60 * 1000, now, false),
    'in 4h 22m'
  );

  const records: Record<string, RadarAiringRecord> = {
    edgerunners: {
      showId: 'edgerunners',
      source: 'anilist',
      nextEpisodeNumber: 9,
      nextAiringAtMs: now + 3 * 60 * 60 * 1000, // Today
      fetchedAt: now,
    },
    encounter: {
      showId: 'encounter',
      source: 'tmdb',
      nextEpisodeNumber: 15,
      nextAiringAtMs: now + 3 * 24 * 60 * 60 * 1000, // Week + behind (watched 12, latest 14)
      nextAirDateOnly: true,
      lastAiredEpisodeNumber: 14,
      fetchedAt: now,
    },
    'secret-love-affair': {
      showId: 'secret-love-affair',
      source: 'tmdb',
      nextEpisodeNumber: 1,
      nextAiringAtMs: now + 15 * 24 * 60 * 60 * 1000, // Upcoming
      nextAirDateOnly: true,
      fetchedAt: now,
    },
  };

  const all = classifyRadarItems(INITIAL_SHOWS, records, now, 'all');
  assert.equal(all.today.length, 1);
  assert.equal(all.today[0].show.id, 'edgerunners');
  assert.equal(all.today[0].isBehind, true);
  assert.equal(all.behind.length, 1); // encounter (edgerunners shown in Today without duplication)
  assert.equal(all.week.length, 1);
  assert.equal(all.week[0].show.id, 'encounter');
  assert.equal(all.upcoming.length, 1);

  const behindOnly = classifyRadarItems(INITIAL_SHOWS, records, now, 'behind');
  assert.equal(behindOnly.behind.length, 2); // both edgerunners (7 < 8) + encounter (12 < 14)

  const dramasOnly = classifyRadarItems(INITIAL_SHOWS, records, now, 'dramas');
  assert.equal(dramasOnly.today.length, 0);
  assert.equal(dramasOnly.week.length, 1);

  // Strict exclusions for "Recently Aired (Unwatched)":
  const dayMs = 24 * 60 * 60 * 1000;
  const strictShows = [
    // Watching + FINISHED + aired 10 days ago => INCLUDED in behind
    { ...INITIAL_SHOWS[0], id: 'watch-recent-fin', status: 'watching' as const, episodesWatched: 10, totalEpisodes: 12 },
    // Watching + FINISHED + aired 45 days ago => EXCLUDED from behind
    { ...INITIAL_SHOWS[0], id: 'watch-old-fin', status: 'watching' as const, episodesWatched: 10, totalEpisodes: 74 },
    // Watching + RELEASING + behind => INCLUDED in behind
    { ...INITIAL_SHOWS[0], id: 'watch-ongoing', status: 'watching' as const, episodesWatched: 3, totalEpisodes: 12 },
    // Backlog/Planning + RELEASING + upcoming => EXCLUDED from behind, INCLUDED in week
    { ...INITIAL_SHOWS[0], id: 'backlog-ongoing', status: 'planned' as const, episodesWatched: 0, totalEpisodes: 12 },
    // Backlog/Planning + FINISHED => EXCLUDED everywhere
    { ...INITIAL_SHOWS[0], id: 'backlog-fin', status: 'planned' as const, episodesWatched: 0, totalEpisodes: 12 },
    // Completed / Dropped / Paused => EXCLUDED everywhere
    { ...INITIAL_SHOWS[0], id: 'user-done', status: 'completed' as const, episodesWatched: 12, totalEpisodes: 12 },
    { ...INITIAL_SHOWS[0], id: 'user-dropped', status: 'dropped' as const, episodesWatched: 2, totalEpisodes: 12 },
    { ...INITIAL_SHOWS[0], id: 'user-paused', status: 'paused' as const, episodesWatched: 2, totalEpisodes: 12 },
  ];
  const strictRecords: Record<string, RadarAiringRecord> = {
    'watch-recent-fin': {
      showId: 'watch-recent-fin',
      source: 'tmdb',
      status: 'Ended',
      lastAiredEpisodeNumber: 12,
      lastAiredAtMs: now - 10 * dayMs,
      fetchedAt: now,
    },
    'watch-old-fin': {
      showId: 'watch-old-fin',
      source: 'anilist',
      status: 'FINISHED',
      lastAiredEpisodeNumber: 74,
      lastAiredAtMs: now - 45 * dayMs,
      fetchedAt: now,
    },
    'watch-ongoing': {
      showId: 'watch-ongoing',
      source: 'anilist',
      status: 'RELEASING',
      lastAiredEpisodeNumber: 5,
      fetchedAt: now,
    },
    'backlog-ongoing': {
      showId: 'backlog-ongoing',
      source: 'tmdb',
      status: 'Returning Series',
      lastAiredEpisodeNumber: 4,
      nextEpisodeNumber: 5,
      nextAiringAtMs: now + 3 * dayMs,
      nextAirDateOnly: true,
      fetchedAt: now,
    },
    'backlog-fin': {
      showId: 'backlog-fin',
      source: 'anilist',
      status: 'FINISHED',
      lastAiredEpisodeNumber: 12,
      lastAiredAtMs: now - 5 * dayMs,
      fetchedAt: now,
    },
    'user-done': {
      showId: 'user-done',
      source: 'anilist',
      status: 'RELEASING',
      lastAiredEpisodeNumber: 12,
      nextEpisodeNumber: 13,
      nextAiringAtMs: now + 2 * dayMs,
      fetchedAt: now,
    },
    'user-dropped': {
      showId: 'user-dropped',
      source: 'anilist',
      status: 'RELEASING',
      lastAiredEpisodeNumber: 8,
      nextEpisodeNumber: 9,
      nextAiringAtMs: now + 2 * dayMs,
      fetchedAt: now,
    },
    'user-paused': {
      showId: 'user-paused',
      source: 'tmdb',
      status: 'Returning Series',
      lastAiredEpisodeNumber: 8,
      nextEpisodeNumber: 9,
      nextAiringAtMs: now + 2 * dayMs,
      fetchedAt: now,
    },
  };

  const strictAll = classifyRadarItems(strictShows, strictRecords, now, 'all');
  assert.deepEqual(
    strictAll.behind.map((item) => item.show.id).sort(),
    ['watch-ongoing', 'watch-recent-fin']
  );
  assert.deepEqual(
    strictAll.week.map((item) => item.show.id),
    ['backlog-ongoing']
  );
  assert.equal(strictAll.today.length, 0);
  assert.equal(strictAll.upcoming.length, 0);

  const strictBehind = classifyRadarItems(strictShows, strictRecords, now, 'behind');
  assert.deepEqual(
    strictBehind.behind.map((item) => item.show.id).sort(),
    ['watch-ongoing', 'watch-recent-fin']
  );

  // Per-entry freshness & automatic refresh selection
  assert.equal(isRadarEntryFresh({ fetchedAt: now - RADAR_CACHE_TTL_MS + 1000 }, now), true);
  assert.equal(isRadarEntryFresh({ fetchedAt: now - RADAR_CACHE_TTL_MS - 1000 }, now), false);
  assert.equal(isRadarEntryFresh(undefined, now), false);

  const testShows = [
    { ...INITIAL_SHOWS[0], id: 'fresh', status: 'watching' as const, kind: 'Anime' as const, anilistId: 1 },
    { ...INITIAL_SHOWS[0], id: 'missing', status: 'watching' as const, kind: 'Anime' as const, anilistId: 2 },
    { ...INITIAL_SHOWS[0], id: 'stale', status: 'planned' as const, kind: 'K-Drama' as const, tmdbId: 3 },
    { ...INITIAL_SHOWS[0], id: 'done', status: 'completed' as const, kind: 'Anime' as const, anilistId: 4 },
    { ...INITIAL_SHOWS[0], id: 'no-id', status: 'watching' as const, kind: 'Anime' as const, anilistId: undefined },
  ];
  const needing = getShowsNeedingRadarRefresh(
    testShows,
    {
      fresh: { showId: 'fresh', source: 'anilist', fetchedAt: now - 1000 },
      stale: { showId: 'stale', source: 'tmdb', fetchedAt: now - RADAR_CACHE_TTL_MS - 500 },
    },
    now
  );
  assert.deepEqual(
    needing.map((s) => s.id),
    ['missing', 'stale']
  );
});
