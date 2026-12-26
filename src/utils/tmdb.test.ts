import assert from 'node:assert/strict';
import test from 'node:test';
import type { ShowEntry, TmdbTvDetails, TmdbTvResult } from '../types';
import {
  buildTmdbImageUrl,
  buildTmdbRequest,
  mapTmdbToNewShow,
  mapTmdbToShowUpdate,
  pickBestTextlessImage,
  pickBestTmdbMatch,
  shouldHydrateDrama,
} from './tmdb';

const BASE_DRAMA: ShowEntry = {
  id: 'encounter',
  index: 7,
  title: 'Encounter',
  originalTitle: '남자친구',
  year: 2018,
  kind: 'K-Drama',
  studio: 'tvN',
  episodesWatched: 12,
  totalEpisodes: 16,
  minutesPerEpisode: 65,
  status: 'watching',
  mood: 'slow-burn-yearning',
  format: 'poster',
  imageUrl: '/src/assets/images/cinema_encounter_1798103644253.jpg',
  quote: 'Even a quiet dusk can open a door.',
  reflection: 'Still water and warm Havana balconies.',
  traits: ['Slow-burn'],
  streaming: ['Viki'],
  cast: [{ name: 'Cha Soo-hyun', role: 'Lead', initials: 'CS' }],
  rating: 8.1,
  lastUpdated: '2026-12-20',
};

test('buildTmdbRequest uses Bearer header for eyJ tokens and api_key param for v3 keys', () => {
  const bearerReq = buildTmdbRequest('/search/tv', { query: 'Encounter' }, 'eyJhbGciOiJIUzI1NiJ9.abc.def');
  assert.equal(bearerReq.authMode, 'bearer');
  assert.equal(bearerReq.headers.Authorization, 'Bearer eyJhbGciOiJIUzI1NiJ9.abc.def');
  assert.equal(bearerReq.url.includes('api_key='), false);
  assert.equal(bearerReq.url.includes('query=Encounter'), true);

  const v3Req = buildTmdbRequest('/tv/82580', { language: 'en-US' }, '1234567890abcdef');
  assert.equal(v3Req.authMode, 'api_key');
  assert.equal(v3Req.headers.Authorization, undefined);
  assert.equal(v3Req.url.includes('api_key=1234567890abcdef'), true);
});

test('buildTmdbImageUrl builds w780 poster and w1280 backdrop URLs', () => {
  assert.equal(
    buildTmdbImageUrl('/abc.jpg', 'poster'),
    'https://image.tmdb.org/t/p/w780/abc.jpg'
  );
  assert.equal(
    buildTmdbImageUrl('xyz.jpg', 'backdrop'),
    'https://image.tmdb.org/t/p/w1280/xyz.jpg'
  );
  assert.equal(buildTmdbImageUrl(null, 'poster'), undefined);
});

test('pickBestTmdbMatch selects the exact Korean drama over unrelated English titles', () => {
  const results: TmdbTvResult[] = [
    {
      id: 999,
      name: 'Encounter',
      original_name: 'Encounter',
      original_language: 'en',
      first_air_date: '2021-01-01',
      poster_path: '/wrong.jpg',
      backdrop_path: null,
    },
    {
      id: 82580,
      name: 'Encounter',
      original_name: '남자친구',
      original_language: 'ko',
      first_air_date: '2018-11-28',
      poster_path: '/right.jpg',
      backdrop_path: '/right-bg.jpg',
    },
  ];

  const picked = pickBestTmdbMatch(results, BASE_DRAMA);
  assert.equal(picked?.id, 82580);
});

test('mapTmdbToShowUpdate preserves fallback image and binds live TMDB metadata', () => {
  const details: TmdbTvDetails = {
    id: 82580,
    name: 'Encounter',
    original_name: '남자친구',
    poster_path: '/poster.jpg',
    backdrop_path: '/backdrop.jpg',
    first_air_date: '2018-11-28',
    overview: 'A politician daughter meets a free-spirited young man in Havana.',
    vote_average: 7.9,
    number_of_episodes: 16,
    networks: [{ id: 866, name: 'tvN' }],
    genres: [{ id: 18, name: 'Drama' }],
  };

  const updated = mapTmdbToShowUpdate(BASE_DRAMA, details);
  assert.equal(updated.tmdbId, 82580);
  assert.equal(updated.imageUrl, 'https://image.tmdb.org/t/p/w780/poster.jpg');
  assert.equal(updated.bannerUrl, 'https://image.tmdb.org/t/p/w1280/backdrop.jpg');
  assert.equal(updated.fallbackImageUrl, '/src/assets/images/cinema_encounter_1798103644253.jpg');
  assert.equal(updated.totalEpisodes, 16);
  assert.equal(updated.rating, 8.1); // preserves existing user rating
  assert.equal(updated.synopsis, 'A politician daughter meets a free-spirited young man in Havana.');

  const paused = mapTmdbToShowUpdate(
    { ...BASE_DRAMA, status: 'paused', episodesWatched: 6, rating: 7.2 },
    details
  );
  assert.equal(paused.status, 'paused');
  assert.equal(paused.rating, 7.2);

  const dropped = mapTmdbToShowUpdate(
    { ...BASE_DRAMA, status: 'dropped', episodesWatched: 16, rating: 2.0 },
    details
  );
  assert.equal(dropped.status, 'dropped');
  assert.equal(dropped.rating, 2.0);

  const unrated = mapTmdbToShowUpdate(
    { ...BASE_DRAMA, status: 'watching', episodesWatched: 16, rating: 0 },
    details
  );
  assert.equal(unrated.status, 'completed');
  assert.equal(unrated.rating, 7.9);

  assert.equal(
    shouldHydrateDrama({ ...BASE_DRAMA, tmdbId: 82580, imageUrl: 'https://img.example/d.jpg' }),
    false
  );
  assert.equal(
    shouldHydrateDrama({ ...BASE_DRAMA, tmdbId: 82580, imageUrl: 'https://img.example/d.jpg' }, true),
    true
  );
  assert.equal(
    shouldHydrateDrama({ ...BASE_DRAMA, tmdbId: 82580, imageUrl: '' }),
    true
  );
});

test('mapTmdbToNewShow infers drama kind and builds valid pinned ShowEntry', () => {
  const details: TmdbTvDetails = {
    id: 121970,
    name: 'The Rational Life',
    original_name: '理智派生活',
    original_language: 'zh',
    origin_country: ['CN'],
    poster_path: '/rl.jpg',
    backdrop_path: '/rl-bg.jpg',
    first_air_date: '2021-03-31',
    overview: 'A calm career woman navigates office politics and unexpected love.',
    vote_average: 8.4,
    number_of_episodes: 35,
  };

  const entry = mapTmdbToNewShow(details, 'cozy-solitude', 11, 'poster');
  assert.equal(entry.id, 'tmdb-121970');
  assert.equal(entry.kind, 'C-Drama');
  assert.equal(entry.totalEpisodes, 35);
  assert.equal(entry.imageUrl, 'https://image.tmdb.org/t/p/w780/rl.jpg');
  assert.equal(entry.bannerUrl, 'https://image.tmdb.org/t/p/w1280/rl-bg.jpg');
});

test('pickBestTextlessImage prefers iso_639_1 === null and highest vote_average', () => {
  const best = pickBestTextlessImage([
    { file_path: '/titled.jpg', iso_639_1: 'en', vote_average: 9.8, vote_count: 20 },
    { file_path: '/clean-low.jpg', iso_639_1: null, vote_average: 5.0, vote_count: 2 },
    { file_path: '/clean-top.jpg', iso_639_1: null, vote_average: 8.6, vote_count: 14 },
  ]);
  assert.equal(best, '/clean-top.jpg');
  assert.equal(pickBestTextlessImage([]), null);
});
