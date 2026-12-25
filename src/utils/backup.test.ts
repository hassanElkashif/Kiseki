import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_STATE } from '../data/seed';
import type { AppState, ShowEntry } from '../types';
import {
  AUTO_BACKUP_EDIT_THRESHOLD,
  AUTO_BACKUP_INTERVAL_MS,
  BACKUP_FORMAT_VERSION,
  createBackupPayload,
  formatActivityTooltip,
  formatCompactActivityLabel,
  formatRelativeAge,
  getBackupFilename,
  mergeBackupState,
  parseAndValidateBackupJson,
  replaceBackupState,
  shouldTriggerAutoBackup,
} from './backup';

test('getBackupFilename formats timestamped filename YYYY-MM-DD-HHmm', () => {
  const date = new Date(2026, 11, 24, 9, 5);
  assert.equal(getBackupFilename(date), 'kiseki-backup-2026-12-24-0905.json');
});

test('formatRelativeAge and activity label formatters handle saved, exported, and synced states', () => {
  const now = Date.UTC(2026, 11, 25, 18, 0, 0);
  assert.equal(formatRelativeAge(now - 20_000, now), 'just now');
  assert.equal(formatRelativeAge(now - 4 * 60_000, now), '4m ago');
  assert.equal(formatRelativeAge(now - 3 * 3_600_000, now), '3h ago');
  assert.equal(formatRelativeAge(now - 2 * 86_400_000, now), '2d ago');

  assert.equal(
    formatCompactActivityLabel({ kind: 'saved', atMs: now - 5 * 60_000 }, now),
    'Saved 5m ago'
  );
  assert.equal(
    formatCompactActivityLabel({ kind: 'exported', atMs: now - 10_000 }, now),
    'Saved just now'
  );
  assert.equal(
    formatCompactActivityLabel({ kind: 'synced', atMs: now - 2 * 60_000 }, now),
    'Synced 2m ago'
  );
  assert.ok(
    formatActivityTooltip({ kind: 'synced', atMs: now - 2 * 60_000 }, now).startsWith(
      'Last synced with AniList 2m ago'
    )
  );
  assert.ok(
    formatActivityTooltip({ kind: 'exported', atMs: now - 2 * 60_000 }, now).startsWith(
      'Last JSON backup exported 2m ago'
    )
  );
  assert.equal(formatActivityTooltip(null, now), 'Export JSON Backup');
});

test('shouldTriggerAutoBackup triggers after 5+ edits or every 30 minutes when enabled', () => {
  const now = 1_700_000_000_000;
  assert.equal(
    shouldTriggerAutoBackup({
      enabled: false,
      editsSinceBackup: 10,
      lastAutoBackupAtMs: null,
      nowMs: now,
    }),
    false
  );
  assert.equal(
    shouldTriggerAutoBackup({
      enabled: true,
      editsSinceBackup: AUTO_BACKUP_EDIT_THRESHOLD - 1,
      lastAutoBackupAtMs: null,
      nowMs: now,
    }),
    false
  );
  assert.equal(
    shouldTriggerAutoBackup({
      enabled: true,
      editsSinceBackup: AUTO_BACKUP_EDIT_THRESHOLD,
      lastAutoBackupAtMs: null,
      nowMs: now,
    }),
    true
  );
  // Anti-spam: won't re-trigger right after a session backup
  assert.equal(
    shouldTriggerAutoBackup({
      enabled: true,
      editsSinceBackup: 6,
      lastAutoBackupAtMs: now - 60_000,
      nowMs: now,
    }),
    false
  );
  // Re-triggers after 30 minutes when new edits exist
  assert.equal(
    shouldTriggerAutoBackup({
      enabled: true,
      editsSinceBackup: 1,
      lastAutoBackupAtMs: now - AUTO_BACKUP_INTERVAL_MS,
      nowMs: now,
    }),
    true
  );
});

test('createBackupPayload wraps full AppState with metadata', () => {
  const date = new Date('2026-12-24T12:00:00.000Z');
  const payload = createBackupPayload(INITIAL_STATE, date);

  assert.equal(payload.app, 'kiseki');
  assert.equal(payload.version, BACKUP_FORMAT_VERSION);
  assert.equal(payload.exportedAt, '2026-12-24T12:00:00.000Z');
  assert.equal(payload.state.shows.length, INITIAL_STATE.shows.length);
  assert.equal(payload.state.shows[0].index, 1);
  assert.equal(payload.state.pinnedQuoteShowId, INITIAL_STATE.pinnedQuoteShowId);
});

test('parseAndValidateBackupJson accepts valid wrapped and raw payloads', () => {
  const wrapped = JSON.stringify(createBackupPayload(INITIAL_STATE));
  const resWrapped = parseAndValidateBackupJson(wrapped);
  assert.equal(resWrapped.ok, true);
  if (resWrapped.ok) {
    assert.equal(resWrapped.count, INITIAL_STATE.shows.length);
    assert.equal(resWrapped.state.shows[0].title, INITIAL_STATE.shows[0].title);
  }

  const raw = JSON.stringify(INITIAL_STATE);
  const resRaw = parseAndValidateBackupJson(raw);
  assert.equal(resRaw.ok, true);
  if (resRaw.ok) {
    assert.equal(resRaw.count, INITIAL_STATE.shows.length);
  }
});

test('parseAndValidateBackupJson rejects empty, malformed, and schema-invalid JSON', () => {
  assert.equal(parseAndValidateBackupJson('').ok, false);
  assert.equal(parseAndValidateBackupJson('{ broken json').ok, false);
  assert.equal(parseAndValidateBackupJson('[]').ok, false);
  assert.equal(parseAndValidateBackupJson('{"foo":"bar"}').ok, false);
  assert.equal(parseAndValidateBackupJson('{"shows":[]}').ok, false);
  assert.equal(parseAndValidateBackupJson('{"shows":[{}]}').ok, false);
});

test('mergeBackupState deduplicates, preserves existing dramas, and updates newer progress', () => {
  const newerEdgerunners: ShowEntry = {
    ...INITIAL_STATE.shows.find((s) => s.id === 'edgerunners')!,
    episodesWatched: 10,
    status: 'completed',
    quote: 'Updated moonlight quote',
    lastUpdated: '2026-12-28',
  };

  const brandNewAnime: ShowEntry = {
    ...INITIAL_STATE.shows[0],
    id: 'anilist-1',
    anilistId: 1,
    title: 'Cowboy Bebop',
    originalTitle: 'カウボーイビバップ',
    episodesWatched: 5,
    totalEpisodes: 26,
    status: 'watching',
    quote: 'See you space cowboy.',
    lastUpdated: '2026-12-24',
  };

  const incoming: AppState = {
    shows: [newerEdgerunners, brandNewAnime],
    favoriteHeroId: 'anilist-1',
    pinnedQuoteShowId: 'anilist-1',
    streakDays: 22,
    lastLogDate: '2026-12-28',
  };

  const merged = mergeBackupState(INITIAL_STATE, incoming);
  assert.equal(merged.added, 1);
  assert.equal(merged.updated, 1);
  assert.equal(merged.state.shows.length, INITIAL_STATE.shows.length + 1);
  assert.equal(merged.state.streakDays, 22);
  assert.equal(merged.state.lastLogDate, '2026-12-28');

  const edgerunners = merged.state.shows.find((s) => s.id === 'edgerunners')!;
  assert.equal(edgerunners.episodesWatched, 10);
  assert.equal(edgerunners.status, 'completed');
  assert.equal(edgerunners.quote, 'Updated moonlight quote');

  // Existing K-Drama stays completely intact
  const encounter = merged.state.shows.find((s) => s.id === 'encounter');
  assert.ok(encounter);
  assert.equal(encounter?.kind, 'K-Drama');
});

test('replaceBackupState replaces shows and ensures valid hero/quote pointers', () => {
  const customOnly: AppState = {
    shows: [
      {
        ...INITIAL_STATE.shows[0],
        id: 'only-show',
        title: 'Pluto',
      },
    ],
    favoriteHeroId: 'missing-id',
    pinnedQuoteShowId: 'missing-id',
    streakDays: 3,
    lastLogDate: '2026-12-24',
  };

  const replaced = replaceBackupState(customOnly);
  assert.equal(replaced.shows.length, 1);
  assert.equal(replaced.shows[0].index, 1);
  assert.equal(replaced.favoriteHeroId, 'only-show');
  assert.equal(replaced.pinnedQuoteShowId, 'only-show');
});
