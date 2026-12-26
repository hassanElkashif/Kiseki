import test from 'node:test';
import assert from 'node:assert/strict';
import type { AniListCollectionEntry } from './anilist';
import { computeTasteClash } from './tasteClash';

function makeEntry(
  id: number,
  title: string,
  score: number,
  genres: string[],
  status = 'COMPLETED'
): AniListCollectionEntry {
  return {
    id: id * 10,
    status,
    progress: 12,
    score,
    media: {
      id,
      title: { romaji: title, english: title, native: title },
      coverImage: { extraLarge: null, large: null, color: '#A78BFA' },
      bannerImage: null,
      episodes: 12,
      averageScore: 85,
      seasonYear: 2023,
      genres,
      description: 'Test entry',
      studios: { nodes: [{ name: 'Studio' }] },
    },
  };
}

test('computeTasteClash finds shared favorites and rating disagreements', () => {
  const listA = [
    makeEntry(1, 'Frieren', 9.5, ['Drama', 'Fantasy']),
    makeEntry(2, 'Chainsaw Man', 9.0, ['Action', 'Sci-Fi']),
    makeEntry(3, 'Monster', 10.0, ['Psychological', 'Mystery']),
  ];
  const listB = [
    makeEntry(1, 'Frieren', 9.0, ['Drama', 'Fantasy']),
    makeEntry(2, 'Chainsaw Man', 5.0, ['Action', 'Sci-Fi']),
    makeEntry(4, 'NANA', 9.0, ['Romance', 'Drama']),
  ];

  const clash = computeTasteClash('alice', listA, 'bob', listB);
  assert.equal(clash.sharedCount, 2);
  assert.equal(clash.bothScoredCount, 2);
  assert.equal(clash.sharedFavorites.length, 1);
  assert.equal(clash.sharedFavorites[0].title, 'Frieren');
  assert.equal(clash.biggestDisagreements.length, 1);
  assert.equal(clash.biggestDisagreements[0].title, 'Chainsaw Man');
  assert.equal(clash.biggestDisagreements[0].diff, 4);
  assert.ok(clash.compatibility >= 5 && clash.compatibility <= 99);
  assert.ok(clash.verdict.length > 10);
});

test('computeTasteClash handles zero overlap honestly', () => {
  const clash = computeTasteClash(
    'a',
    [makeEntry(1, 'Frieren', 9, ['Drama'])],
    'b',
    [makeEntry(2, 'Gintama', 9, ['Comedy'])]
  );
  assert.equal(clash.sharedCount, 0);
  assert.ok(clash.compatibility < 25);
  assert.match(clash.verdict, /Zero overlap/i);
});
