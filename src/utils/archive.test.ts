import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_SHOWS, SAMPLE_IMPORT_CSV } from '../data/seed';
import {
  calculateMoodDNA,
  calculateStats,
  extractAvailableGenres,
  filterShows,
  formatEpisodeReadout,
  formatIndex,
  getSoulAuraPalette,
  parseCsvImport,
  pickGachaShow,
  stepEpisode,
} from './archive';

test('formatIndex and formatEpisodeReadout zero-pad cleanly', () => {
  assert.equal(formatIndex(1), '01');
  assert.equal(formatIndex(10), '10');
  assert.equal(formatEpisodeReadout(8, 12), 'EP 08 / 12');
  assert.equal(formatEpisodeReadout(15, 12), 'EP 12 / 12');
  assert.equal(formatEpisodeReadout(-2, 12), 'EP 00 / 12');
});

test('stepEpisode clamps range and detects 100% completion transition', () => {
  const edgerunners = INITIAL_SHOWS.find((s) => s.id === 'edgerunners')!;
  const nearEnd = { ...edgerunners, episodesWatched: 9, status: 'watching' as const };
  const result = stepEpisode(nearEnd, 1, '2026-12-24');

  assert.equal(result.show.episodesWatched, 10);
  assert.equal(result.show.status, 'completed');
  assert.equal(result.justCompleted, true);
  assert.equal(result.show.lastUpdated, '2026-12-24');

  const steppedPast = stepEpisode(result.show, 1, '2026-12-24');
  assert.equal(steppedPast.show.episodesWatched, 10);
  assert.equal(steppedPast.justCompleted, false);

  const steppedDown = stepEpisode(result.show, -1, '2026-12-24');
  assert.equal(steppedDown.show.episodesWatched, 9);
  assert.equal(steppedDown.show.status, 'watching');
});

test('calculateStats computes counts and hours watched accurately', () => {
  const stats = calculateStats(INITIAL_SHOWS, 14);
  assert.equal(stats.totalLogged, 10);
  assert.equal(stats.completedCount, 4);
  assert.equal(stats.watchingCount, 4);
  assert.equal(stats.plannedCount, 2);
  assert.equal(stats.streakDays, 14);
  assert.ok(stats.hoursWatched > 80);
});

test('calculateMoodDNA and getSoulAuraPalette rank logged moods', () => {
  const dna = calculateMoodDNA(INITIAL_SHOWS);
  assert.equal(dna.length, 5);
  assert.equal(
    dna.reduce((sum, item) => sum + item.count, 0),
    INITIAL_SHOWS.length
  );
  const aura = getSoulAuraPalette(INITIAL_SHOWS);
  assert.match(aura.primary, /^#[0-9A-Fa-f]{6}$/);
  assert.match(aura.secondary, /^#[0-9A-Fa-f]{6}$/);
});

test('filterShows matches mood stamp and search text across scripts', () => {
  const rain = filterShows(INITIAL_SHOWS, 'melancholic-rain');
  assert.equal(rain.length, 2);

  const searchJp = filterShows(INITIAL_SHOWS, 'all', '葬送');
  assert.equal(searchJp.length, 1);
  assert.equal(searchJp[0].id, 'frieren');

  const empty = filterShows(INITIAL_SHOWS, 'cozy-solitude', 'chainsaw');
  assert.equal(empty.length, 0);

  const genreShows = [
    { ...INITIAL_SHOWS[0], id: 'g1', genres: ['Drama', 'Romance'] },
    { ...INITIAL_SHOWS[1], id: 'g2', genres: ['Action', 'Sci-Fi'] },
    { ...INITIAL_SHOWS[2], id: 'g3', genres: ['Slice of Life', 'Drama'] },
  ];
  const genres = extractAvailableGenres(genreShows);
  assert.deepEqual(genres.slice(0, 5), ['Action', 'Romance', 'Sci-Fi', 'Slice of Life', 'Drama']);
  assert.deepEqual(
    filterShows(genreShows, 'all', '', 'sci-fi').map((s) => s.id),
    ['g2']
  );
  assert.deepEqual(
    filterShows(genreShows, 'all', '', 'drama').map((s) => s.id),
    ['g1', 'g3']
  );
});

test('pickGachaShow prioritizes unwatched entries deterministically', () => {
  const picked = pickGachaShow(INITIAL_SHOWS, 'neon-adrenaline', 0.1);
  assert.ok(picked !== null);
  assert.notEqual(picked!.status, 'completed');
  assert.equal(picked!.mood, 'neon-adrenaline');

  const pickedOther = pickGachaShow(INITIAL_SHOWS, 'neon-adrenaline', 0.1, picked!.id);
  assert.ok(pickedOther !== null);
  assert.notEqual(pickedOther!.id, picked!.id);
});

test('parseCsvImport parses 8-column positional CSV rows cleanly', () => {
  const rows = parseCsvImport(SAMPLE_IMPORT_CSV);
  assert.equal(rows.length, 4);
  assert.equal(rows[0].title, 'Pluto');
  assert.equal(rows[0].status, 'watching');
  assert.equal(rows[1].title, 'My Liberation Notes');
  assert.equal(rows[1].kind, 'K-Drama');
  assert.equal(rows[1].status, 'completed');
  assert.equal(rows[3].status, 'planned');
});
