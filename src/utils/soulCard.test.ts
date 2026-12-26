import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_SHOWS } from '../data/seed';
import {
  QUICK_PICK_PRESETS,
  buildSoulCardDataFromPicks,
  buildSoulCardDataFromShows,
  computeMediumSplit,
  formatSoulCardShareText,
  generateTasteRoast,
} from './soulCard';

test('computeMediumSplit calculates anime vs drama percentages cleanly', () => {
  const split = computeMediumSplit([
    { kind: 'Anime' },
    { kind: 'Anime' },
    { kind: 'Anime' },
    { kind: 'K-Drama' },
  ]);
  assert.equal(split.animeCount, 3);
  assert.equal(split.dramaCount, 1);
  assert.equal(split.animePercent, 75);
  assert.equal(split.dramaPercent, 25);
});

test('buildSoulCardDataFromShows summarizes archive and generates witty roast', () => {
  const card = buildSoulCardDataFromShows(INITIAL_SHOWS, 'Hassan');
  assert.equal(card.ownerLabel, 'Hassan');
  assert.equal(card.totalShows, INITIAL_SHOWS.length);
  assert.ok(card.totalEpisodesWatched > 100);
  assert.equal(card.topTitles.length, 5);
  assert.ok(card.roastLine.length > 10);
  assert.equal(card.split.animePercent + card.split.dramaPercent, 100);
});

test('buildSoulCardDataFromPicks works for zero-library visitors', () => {
  const card = buildSoulCardDataFromPicks(QUICK_PICK_PRESETS.slice(0, 3));
  assert.equal(card.totalShows, 3);
  assert.equal(card.topTitles.length, 3);
  const shareText = formatSoulCardShareText(card);
  assert.match(shareText, /KISEKI SOUL CARD/);
  assert.match(shareText, /Top picks:/);
});

test('generateTasteRoast responds to heavy drama split', () => {
  const roast = generateTasteRoast(
    'slow-burn-yearning',
    ['Romance', 'Drama'],
    { animeCount: 1, dramaCount: 5, animePercent: 17, dramaPercent: 83 },
    96
  );
  assert.match(roast, /OSTs|umbrellas|glances/i);
});
