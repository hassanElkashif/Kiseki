import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_SHOWS } from '../data/seed';
import type { AniListMedia } from '../types';
import {
  cleanAniListDescription,
  getPreferredAniListTitle,
  getSafeHexColor,
  mapAniListToNewShow,
  mapAniListToShowUpdate,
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
  assert.equal(updated.rating, 9.1);
  assert.equal(updated.studio, 'MADHOUSE');
  assert.equal(updated.originalTitle, '葬送のフリーレン');
  assert.deepEqual(updated.genres, ['Adventure', 'Drama', 'Fantasy']);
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
