import assert from 'node:assert/strict';
import test from 'node:test';
import type { ShowEntry, TmdbTvDetails, TmdbTvResult } from '../types';
import {
  mapMdlStatus,
  mergeMdlEntriesIntoShows,
  parseMdlCsv,
  parseMdlSmartPaste,
  pickBestDramaTmdbMatch,
} from './mdl';

test('mapMdlStatus maps MDL statuses cleanly and flags Dropped', () => {
  assert.deepEqual(mapMdlStatus('Currently Watching'), { status: 'watching', isDropped: false });
  assert.deepEqual(mapMdlStatus('Completed'), { status: 'completed', isDropped: false });
  assert.deepEqual(mapMdlStatus('Plan to Watch'), { status: 'planned', isDropped: false });
  assert.deepEqual(mapMdlStatus('On-Hold'), { status: 'planned', isDropped: false });
  assert.deepEqual(mapMdlStatus('Dropped'), { status: 'dropped', isDropped: true });
});

test('parseMdlCsv detects common MDL headers, handles quotes, and skips Dropped unless opted in', () => {
  const csv = [
    'Title,Status,Score,Episodes Seen,Total Episodes,Country,Type',
    '"Crash Landing on You",Completed,9.5,16,16,South Korea,Drama',
    '"The Rational Life",Currently Watching,8.5,12/35,,China,Drama',
    '"Vincenzo",On-Hold,0,0/20,,South Korea,Drama',
    '"Some Show",Dropped,4.0,3/16,,Japan,Drama',
  ].join('\n');

  const excluded = parseMdlCsv(csv, false);
  assert.equal(excluded.droppedCount, 1);
  assert.equal(excluded.entries.length, 3);
  assert.equal(excluded.entries[0].title, 'Crash Landing on You');
  assert.equal(excluded.entries[0].status, 'completed');
  assert.equal(excluded.entries[0].score, 9.5);
  assert.equal(excluded.entries[1].episodesWatched, 12);
  assert.equal(excluded.entries[1].totalEpisodes, 35);
  assert.equal(excluded.entries[2].status, 'planned');

  const included = parseMdlCsv(csv, true);
  assert.equal(included.entries.length, 4);
  assert.equal(included.entries[3].status, 'dropped');
});

test('parseMdlSmartPaste parses title-per-line and tab-separated MDL list rows', () => {
  const text = [
    'Crash Landing on You',
    'The Rational Life 12/35',
    '1\tGoblin\tSouth Korea\t2016\tDrama\t9.5\t16/16\tCompleted',
    '2\tDropped Drama\tSouth Korea\t2022\tDrama\t5.0\t2/16\tDropped',
  ].join('\n');

  const res = parseMdlSmartPaste(text, false);
  assert.equal(res.droppedCount, 1);
  assert.equal(res.entries.length, 3);
  assert.equal(res.entries[0].title, 'Crash Landing on You');
  assert.equal(res.entries[1].title, 'The Rational Life');
  assert.equal(res.entries[1].episodesWatched, 12);
  assert.equal(res.entries[1].totalEpisodes, 35);
  assert.equal(res.entries[1].status, 'watching');
  assert.equal(res.entries[2].title, 'Goblin');
  assert.equal(res.entries[2].status, 'completed');
  assert.equal(res.entries[2].year, 2016);
});

test('pickBestDramaTmdbMatch prioritizes Korean/Chinese/Japanese/Taiwanese/Thai dramas', () => {
  const candidates: TmdbTvResult[] = [
    {
      id: 1,
      name: 'Encounter',
      original_language: 'en',
      origin_country: ['US'],
      poster_path: '/us.jpg',
      backdrop_path: null,
      first_air_date: '2019-01-01',
    },
    {
      id: 83095,
      name: 'Encounter',
      original_name: '남자친구',
      original_language: 'ko',
      origin_country: ['KR'],
      poster_path: '/kr.jpg',
      backdrop_path: '/kr-bg.jpg',
      first_air_date: '2018-11-28',
    },
  ];

  const best = pickBestDramaTmdbMatch(candidates, {
    title: 'Encounter',
    countryOrType: 'South Korea',
  });
  assert.equal(best?.id, 83095);
});

test('mergeMdlEntriesIntoShows deduplicates by TMDB ID/title and preserves custom quotes, moods, and reflections', () => {
  const existing: ShowEntry[] = [
    {
      id: 'drama-rational',
      index: 1,
      title: 'The Rational Life',
      originalTitle: '理智派生活',
      year: 2021,
      kind: 'C-Drama',
      studio: 'Hunan TV',
      episodesWatched: 5,
      totalEpisodes: 35,
      minutesPerEpisode: 45,
      status: 'watching',
      mood: 'cozy-solitude',
      format: 'poster',
      quote: 'My custom quote stays safe.',
      reflection: 'My custom reflection stays safe.',
      traits: ['Warm'],
      streaming: ['Netflix'],
      cast: [],
      rating: 8.0,
      lastUpdated: '2026-12-01',
    },
  ];

  const cloyDetails: TmdbTvDetails = {
    id: 94796,
    name: 'Crash Landing on You',
    original_name: '사랑의 불시착',
    original_language: 'ko',
    origin_country: ['KR'],
    poster_path: '/cloy.jpg',
    backdrop_path: '/cloy-bg.jpg',
    number_of_episodes: 16,
    first_air_date: '2019-12-14',
    genres: [{ id: 18, name: 'Drama' }, { id: 10749, name: 'Romance' }],
    vote_average: 8.7,
    overview: 'A paragliding mishap drops a South Korean heiress in North Korea.',
  };

  const result = mergeMdlEntriesIntoShows(
    existing,
    [
      {
        raw: {
          title: 'The Rational Life',
          status: 'watching',
          episodesWatched: 19,
          totalEpisodes: 35,
          score: 9.0,
          isDropped: false,
        },
        details: {
          id: 121872,
          name: 'The Rational Life',
          original_language: 'zh',
          origin_country: ['CN'],
          poster_path: '/rational.jpg',
          backdrop_path: null,
          number_of_episodes: 35,
        },
      },
      {
        raw: {
          title: 'Crash Landing on You',
          status: 'planned',
          episodesWatched: 0,
          score: 0,
          countryOrType: 'South Korea',
          isDropped: false,
        },
        details: cloyDetails,
      },
    ],
    '2026-12-25'
  );

  assert.equal(result.added, 1);
  assert.equal(result.updated, 1);
  assert.equal(result.unmatched, 0);

  const updatedRational = result.shows.find((s) => s.id === 'drama-rational')!;
  assert.equal(updatedRational.episodesWatched, 19);
  assert.equal(updatedRational.rating, 9.0);
  assert.equal(updatedRational.tmdbId, 121872);
  assert.equal(updatedRational.quote, 'My custom quote stays safe.');
  assert.equal(updatedRational.reflection, 'My custom reflection stays safe.');
  assert.equal(updatedRational.mood, 'cozy-solitude');

  const addedCloy = result.shows.find((s) => s.tmdbId === 94796)!;
  assert.equal(addedCloy.kind, 'K-Drama');
  assert.equal(addedCloy.status, 'planned');
  assert.equal(result.affectedActiveShows.length, 2);
});
