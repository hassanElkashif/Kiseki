import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_SHOWS } from '../data/seed';
import type { AniListMedia } from '../types';
import {
  cleanAniListDescription,
  deriveMoodFromGenres,
  getPreferredAniListTitle,
  getSafeHexColor,
  mapAniListStatusToWatchStatus,
  mapAniListToNewShow,
  mapAniListToShowUpdate,
  mergeAniListCollectionIntoShows,
  shouldHydrateAnime,
  type AniListCollectionEntry,
} from './anilist';

const SAMPLE_MEDIA: AniListMedia = {
  id: 154587,
  title: {
    romaji: 'Sousou no Frieren',
    english: "Frieren: Beyond Journey's End",
    native: '葬送のフリーレン',
  },
  coverImage: {
    extraLarge: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx154587.jpg',
    large: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx154587.jpg',
    color: '#93c5fd',
  },
  bannerImage: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/154587.jpg',
  episodes: 28,
  averageScore: 91,
  seasonYear: 2023,
  genres: ['Adventure', 'Drama', 'Fantasy'],
  description: 'After a ten-year quest.<br><i>A new journey begins.</i> &amp; quiet memories linger.',
  studios: {
    nodes: [{ name: 'MADHOUSE' }],
  },
};

test('cleanAniListDescription strips HTML tags and decodes entities', () => {
  assert.equal(
    cleanAniListDescription(SAMPLE_MEDIA.description),
    'After a ten-year quest.\nA new journey begins. & quiet memories linger.'
  );
  assert.equal(cleanAniListDescription(null), '');
});

test('getSafeHexColor validates strict 6-digit hex strings', () => {
  assert.equal(getSafeHexColor('#93c5fd'), '#93c5fd');
  assert.equal(getSafeHexColor('red'), undefined);
  assert.equal(getSafeHexColor(null), undefined);
});

test('mapAniListToShowUpdate preserves fallback image and binds live AniList metadata', () => {
  const frieren = INITIAL_SHOWS.find((s) => s.id === 'frieren')!;
  const updated = mapAniListToShowUpdate(frieren, SAMPLE_MEDIA);

  assert.equal(updated.anilistId, 154587);
  assert.equal(updated.imageUrl, SAMPLE_MEDIA.coverImage!.extraLarge);
  assert.equal(updated.fallbackImageUrl, frieren.imageUrl);
  assert.equal(updated.bannerUrl, SAMPLE_MEDIA.bannerImage);
  assert.equal(updated.accentColor, '#93c5fd');
  assert.equal(updated.totalEpisodes, 28);
  assert.equal(updated.rating, frieren.rating); // preserves existing user rating
  assert.equal(updated.studio, 'MADHOUSE');
  assert.equal(updated.originalTitle, '葬送のフリーレン');
  assert.deepEqual(updated.genres, ['Adventure', 'Drama', 'Fantasy']);
});

test('mapAniListToShowUpdate preserves paused/dropped status, fills missing rating, and skips already hydrated anime', () => {
  const frieren = INITIAL_SHOWS.find((s) => s.id === 'frieren')!;

  const paused = mapAniListToShowUpdate(
    { ...frieren, status: 'paused', episodesWatched: 10, rating: 8.4 },
    SAMPLE_MEDIA
  );
  assert.equal(paused.status, 'paused');
  assert.equal(paused.rating, 8.4);

  const dropped = mapAniListToShowUpdate(
    { ...frieren, status: 'dropped', episodesWatched: 28, rating: 3.5 },
    SAMPLE_MEDIA
  );
  assert.equal(dropped.status, 'dropped');
  assert.equal(dropped.rating, 3.5);

  const unrated = mapAniListToShowUpdate(
    { ...frieren, status: 'watching', episodesWatched: 28, rating: 0 },
    SAMPLE_MEDIA
  );
  assert.equal(unrated.status, 'completed'); // legitimate transition from episode count
  assert.equal(unrated.rating, 9.1); // fills public score only when unset

  assert.equal(
    shouldHydrateAnime({ ...frieren, anilistId: 154587, imageUrl: 'https://img.example/a.jpg' }),
    false
  );
  assert.equal(
    shouldHydrateAnime({ ...frieren, anilistId: 154587, imageUrl: 'https://img.example/a.jpg' }, true),
    true
  );
  assert.equal(
    shouldHydrateAnime({ ...frieren, anilistId: 154587, imageUrl: '' }),
    true
  );
  assert.equal(
    shouldHydrateAnime({ ...frieren, anilistId: 999, imageUrl: 'https://img.example/a.jpg' }),
    true // mismatched pinned seed ID
  );
});

test('mapAniListToNewShow builds a valid pinned show entry from live AniList response', () => {
  const created = mapAniListToNewShow(SAMPLE_MEDIA, 'melancholic-rain', 11);

  assert.equal(created.id, 'anilist-154587');
  assert.equal(created.title, getPreferredAniListTitle(SAMPLE_MEDIA));
  assert.equal(created.kind, 'Anime');
  assert.equal(created.status, 'planned');
  assert.equal(created.episodesWatched, 0);
  assert.equal(created.totalEpisodes, 28);
  assert.equal(created.bannerUrl, SAMPLE_MEDIA.bannerImage);
  assert.equal(created.accentColor, '#93c5fd');
  assert.equal(created.isPinnedByUser, true);
});

test('mapAniListStatusToWatchStatus maps all 5 AniList statuses cleanly', () => {
  assert.equal(mapAniListStatusToWatchStatus('CURRENT'), 'watching');
  assert.equal(mapAniListStatusToWatchStatus('REPEATING'), 'watching');
  assert.equal(mapAniListStatusToWatchStatus('COMPLETED'), 'completed');
  assert.equal(mapAniListStatusToWatchStatus('PLANNING'), 'planned');
  assert.equal(mapAniListStatusToWatchStatus('PAUSED'), 'paused');
  assert.equal(mapAniListStatusToWatchStatus('DROPPED'), 'dropped');
  assert.equal(mapAniListStatusToWatchStatus('UNKNOWN'), null);
});

test('deriveMoodFromGenres picks sensible Kiseki Mood Stamps from AniList genres', () => {
  assert.equal(deriveMoodFromGenres(['Mystery', 'Thriller']), 'mind-bender');
  assert.equal(deriveMoodFromGenres(['Action', 'Sci-Fi']), 'neon-adrenaline');
  assert.equal(deriveMoodFromGenres(['Romance', 'Drama']), 'slow-burn-yearning');
  assert.equal(deriveMoodFromGenres(['Slice of Life', 'Comedy']), 'cozy-solitude');
  assert.equal(deriveMoodFromGenres(['Adventure', 'Fantasy']), 'melancholic-rain');
});

test('mergeAniListCollectionIntoShows deduplicates, updates progress, preserves custom notes & dramas, and maps all 5 statuses', () => {
  const entries: AniListCollectionEntry[] = [
    {
      id: 101,
      status: 'CURRENT',
      progress: 50,
      score: 9.4,
      media: {
        ...SAMPLE_MEDIA,
        id: 19,
        title: { romaji: 'MONSTER', english: 'Monster', native: 'モンスター' },
        episodes: 74,
        genres: ['Drama', 'Mystery', 'Psychological', 'Thriller'],
      },
    },
    {
      id: 102,
      status: 'COMPLETED',
      progress: 26,
      score: 9.5,
      media: {
        ...SAMPLE_MEDIA,
        id: 1,
        title: { romaji: 'Cowboy Bebop', english: 'Cowboy Bebop', native: 'カウボーイビバップ' },
        episodes: 26,
        genres: ['Action', 'Adventure', 'Drama', 'Sci-Fi'],
      },
    },
    {
      id: 103,
      status: 'DROPPED',
      progress: 2,
      score: 4,
      media: {
        ...SAMPLE_MEDIA,
        id: 999999,
        title: { romaji: 'Dropped Show', english: 'Dropped Show', native: 'ドロップ' },
        episodes: 12,
      },
    },
    {
      id: 104,
      status: 'PAUSED',
      progress: 4,
      score: 0,
      media: {
        ...SAMPLE_MEDIA,
        id: 457,
        title: { romaji: 'Mushishi', english: 'Mushishi', native: '蟲師' },
        episodes: 26,
        genres: ['Slice of Life', 'Supernatural'],
      },
    },
  ];

  const existingMonster = INITIAL_SHOWS.find((s) => s.id === 'monster')!;
  const result = mergeAniListCollectionIntoShows(INITIAL_SHOWS, entries, '2026-12-24');

  assert.equal(result.added, 3);
  assert.equal(result.updated, 1);
  assert.equal(result.skipped, 0);

  const updatedMonster = result.shows.find((s) => s.id === 'monster')!;
  assert.equal(updatedMonster.episodesWatched, 50);
  assert.equal(updatedMonster.rating, 9.4);
  assert.equal(updatedMonster.quote, existingMonster.quote); // custom quote preserved
  assert.equal(updatedMonster.mood, existingMonster.mood); // custom mood preserved

  const bebop = result.shows.find((s) => s.anilistId === 1)!;
  assert.equal(bebop.status, 'completed');
  assert.equal(bebop.episodesWatched, 26);
  assert.equal(bebop.mood, 'neon-adrenaline');

  const mushishi = result.shows.find((s) => s.anilistId === 457)!;
  assert.equal(mushishi.status, 'paused');
  assert.equal(mushishi.mood, 'cozy-solitude');

  const dropped = result.shows.find((s) => s.anilistId === 999999)!;
  assert.equal(dropped.status, 'dropped');

  // K-Drama / C-Drama entries stay intact
  assert.ok(result.shows.some((s) => s.id === 'the-rational-life' && s.kind === 'C-Drama'));
  assert.ok(result.shows.some((s) => s.id === 'encounter' && s.kind === 'K-Drama'));
});
