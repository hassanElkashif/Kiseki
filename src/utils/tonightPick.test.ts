import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterCandidatesByCommitment,
  getEpisodeBoundsForCommitment,
  pickRandomExcluding,
  resolveEffectiveMedium,
} from './tonightPick';

test('getEpisodeBoundsForCommitment returns exact ranges', () => {
  assert.deepEqual(getEpisodeBoundsForCommitment('short'), { min: 1, max: 12 });
  assert.deepEqual(getEpisodeBoundsForCommitment('standard'), { min: 13, max: 24 });
  assert.deepEqual(getEpisodeBoundsForCommitment('long'), { min: 25, max: null });
});

test('filterCandidatesByCommitment filters episodes accurately', () => {
  const sample = [
    { id: 'a', eps: 10 },
    { id: 'b', eps: 12 },
    { id: 'c', eps: 16 },
    { id: 'd', eps: 24 },
    { id: 'e', eps: 35 },
  ];
  assert.deepEqual(
    filterCandidatesByCommitment(sample, (x) => x.eps, 'short').map((x) => x.id),
    ['a', 'b']
  );
  assert.deepEqual(
    filterCandidatesByCommitment(sample, (x) => x.eps, 'standard').map((x) => x.id),
    ['c', 'd']
  );
  assert.deepEqual(
    filterCandidatesByCommitment(sample, (x) => x.eps, 'long').map((x) => x.id),
    ['e']
  );
});

test('resolveEffectiveMedium falls back to anime when TMDB key is missing', () => {
  assert.equal(resolveEffectiveMedium('surprise', false, 0.9), 'anime');
  assert.equal(resolveEffectiveMedium('surprise', true, 0.5), 'kdrama');
  assert.equal(resolveEffectiveMedium('cdrama', true, 0.1), 'cdrama');
});

test('pickRandomExcluding avoids recently shown ids when alternatives exist', () => {
  const items = [{ id: '1' }, { id: '2' }];
  const picked = pickRandomExcluding(items, (x) => x.id, ['1'], 0.0);
  assert.equal(picked?.id, '2');
});
