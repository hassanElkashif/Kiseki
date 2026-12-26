import { MOOD_MAP } from '../data/seed';
import type { MoodStampId } from '../types';
import type { AniListCollectionEntry } from './anilist';
import { deriveMoodFromGenres, getPreferredAniListTitle, getSafeHexColor } from './anilist';

export interface ClashSharedTitle {
  mediaId: number;
  title: string;
  imageUrl?: string;
  scoreA: number;
  scoreB: number;
  combinedScore: number;
  accentHex: string;
}

export interface ClashDisagreement {
  mediaId: number;
  title: string;
  imageUrl?: string;
  scoreA: number;
  scoreB: number;
  diff: number;
  accentHex: string;
}

export interface ClashMoodSummary {
  moodId: MoodStampId;
  label: string;
  jpLabel: string;
  accentHex: string;
  distribution: { id: MoodStampId; label: string; percentage: number; accentHex: string }[];
}

export interface TasteClashResult {
  userA: string;
  userB: string;
  compatibility: number;
  sharedCount: number;
  totalA: number;
  totalB: number;
  bothScoredCount: number;
  meanDiff: number | null;
  sharedFavorites: ClashSharedTitle[];
  biggestDisagreements: ClashDisagreement[];
  moodA: ClashMoodSummary;
  moodB: ClashMoodSummary;
  verdict: string;
}

function summarizeMoods(entries: AniListCollectionEntry[]): ClashMoodSummary {
  const counts = new Map<MoodStampId, number>();
  for (const entry of entries) {
    const mood = deriveMoodFromGenres(entry.media.genres);
    counts.set(mood, (counts.get(mood) ?? 0) + 1);
  }
  const total = Math.max(1, entries.length);
  const distribution = Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([id, count]) => ({
      id,
      label: MOOD_MAP[id].shortLabel,
      percentage: Math.round((count / total) * 100),
      accentHex: MOOD_MAP[id].accentHex,
    }));

  const topId = distribution[0]?.id || 'melancholic-rain';
  const topMeta = MOOD_MAP[topId];
  return {
    moodId: topId,
    label: topMeta.label,
    jpLabel: topMeta.jpLabel,
    accentHex: topMeta.accentHex,
    distribution,
  };
}

export function generateClashVerdict(
  compatibility: number,
  sharedCount: number,
  biggestDisagreement: ClashDisagreement | undefined,
  moodMatch: boolean
): string {
  if (sharedCount === 0) {
    return 'Zero overlap. You two might as well be watching different mediums.';
  }
  if (compatibility >= 85) {
    return 'Dangerously aligned. Stop pretending one of you has niche taste.';
  }
  if (compatibility >= 70) {
    return moodMatch
      ? 'Same braincell, slightly different favorites. Safe to hand over the remote.'
      : 'Strong overlap — you agree on the shows, just not why they hurt.';
  }
  if (compatibility >= 50) {
    if (biggestDisagreement && biggestDisagreement.diff >= 3) {
      return `Civil until "${biggestDisagreement.title}" comes up. Then the group chat burns.`;
    }
    return 'Half soulmates, half rivals. Pick the opener carefully.';
  }
  if (compatibility >= 30) {
    return 'Mutual respect is hanging by a single mutually finished show.';
  }
  return 'Put the remote down. You should never co-curate a watch party.';
}

export function computeTasteClash(
  rawUserA: string,
  entriesA: AniListCollectionEntry[],
  rawUserB: string,
  entriesB: AniListCollectionEntry[]
): TasteClashResult {
  const userA = rawUserA.trim().replace(/^@/, '') || 'User A';
  const userB = rawUserB.trim().replace(/^@/, '') || 'User B';

  const mapA = new Map<number, AniListCollectionEntry>();
  for (const e of entriesA) {
    if (e?.media?.id) mapA.set(e.media.id, e);
  }
  const mapB = new Map<number, AniListCollectionEntry>();
  for (const e of entriesB) {
    if (e?.media?.id) mapB.set(e.media.id, e);
  }

  const sharedEntries: Array<{ a: AniListCollectionEntry; b: AniListCollectionEntry }> = [];
  for (const [id, entryA] of mapA.entries()) {
    const entryB = mapB.get(id);
    if (entryB) sharedEntries.push({ a: entryA, b: entryB });
  }

  const bothScored: Array<{
    a: AniListCollectionEntry;
    b: AniListCollectionEntry;
    scoreA: number;
    scoreB: number;
    diff: number;
  }> = [];

  const sharedFavorites: ClashSharedTitle[] = [];
  for (const pair of sharedEntries) {
    const scoreA = typeof pair.a.score === 'number' && pair.a.score > 0 ? pair.a.score : 0;
    const scoreB = typeof pair.b.score === 'number' && pair.b.score > 0 ? pair.b.score : 0;
    const mood = deriveMoodFromGenres(pair.a.media.genres);
    const accentHex = getSafeHexColor(pair.a.media.coverImage?.color) || MOOD_MAP[mood].accentHex;
    const imageUrl =
      pair.a.media.coverImage?.extraLarge || pair.a.media.coverImage?.large || undefined;
    const title = getPreferredAniListTitle(pair.a.media);

    if (scoreA > 0 && scoreB > 0) {
      bothScored.push({
        a: pair.a,
        b: pair.b,
        scoreA: Number(scoreA.toFixed(1)),
        scoreB: Number(scoreB.toFixed(1)),
        diff: Number(Math.abs(scoreA - scoreB).toFixed(1)),
      });
    }

    const bothLoved = scoreA >= 7 && scoreB >= 7;
    const oneLovedNoScore =
      ((scoreA >= 8 && scoreB === 0) || (scoreB >= 8 && scoreA === 0)) &&
      pair.a.status !== 'DROPPED' &&
      pair.b.status !== 'DROPPED';
    const bothCompletedUnscored =
      scoreA === 0 &&
      scoreB === 0 &&
      pair.a.status === 'COMPLETED' &&
      pair.b.status === 'COMPLETED';

    if (bothLoved || oneLovedNoScore || bothCompletedUnscored) {
      const combinedScore =
        scoreA > 0 && scoreB > 0
          ? Number(((scoreA + scoreB) / 2).toFixed(1))
          : scoreA > 0
            ? scoreA
            : scoreB > 0
              ? scoreB
              : Number(((pair.a.media.averageScore ?? 0) / 10).toFixed(1));
      sharedFavorites.push({
        mediaId: pair.a.media.id,
        title,
        imageUrl,
        scoreA,
        scoreB,
        combinedScore,
        accentHex,
      });
    }
  }

  sharedFavorites.sort((x, y) => y.combinedScore - x.combinedScore || x.title.localeCompare(y.title));

  const biggestDisagreements: ClashDisagreement[] = bothScored
    .filter((item) => item.diff >= 1)
    .sort((x, y) => y.diff - x.diff || y.scoreA + y.scoreB - (x.scoreA + x.scoreB))
    .slice(0, 5)
    .map((item) => {
      const mood = deriveMoodFromGenres(item.a.media.genres);
      return {
        mediaId: item.a.media.id,
        title: getPreferredAniListTitle(item.a.media),
        imageUrl:
          item.a.media.coverImage?.extraLarge || item.a.media.coverImage?.large || undefined,
        scoreA: item.scoreA,
        scoreB: item.scoreB,
        diff: item.diff,
        accentHex: getSafeHexColor(item.a.media.coverImage?.color) || MOOD_MAP[mood].accentHex,
      };
    });

  const moodA = summarizeMoods(entriesA);
  const moodB = summarizeMoods(entriesB);
  const moodMatch = moodA.moodId === moodB.moodId;

  const smallerSize = Math.max(1, Math.min(mapA.size, mapB.size));
  const overlapRatio = Math.min(1, sharedEntries.length / smallerSize);

  const meanDiff =
    bothScored.length > 0
      ? Number(
          (bothScored.reduce((sum, item) => sum + item.diff, 0) / bothScored.length).toFixed(2)
        )
      : null;

  // Weighted blend: rating closeness (55%), shared overlap (30%), mood synergy (15%)
  let compatibility: number;
  if (sharedEntries.length === 0) {
    compatibility = moodMatch ? 18 : 6;
  } else {
    const ratingCloseness =
      meanDiff !== null ? Math.max(0, 1 - meanDiff / 4.5) : 0.65;
    const overlapScore = Math.min(1, Math.sqrt(overlapRatio));
    const moodScore = moodMatch ? 1 : 0.45;
    const raw = ratingCloseness * 55 + overlapScore * 30 + moodScore * 15;
    compatibility = Math.max(5, Math.min(99, Math.round(raw)));
  }

  return {
    userA,
    userB,
    compatibility,
    sharedCount: sharedEntries.length,
    totalA: mapA.size,
    totalB: mapB.size,
    bothScoredCount: bothScored.length,
    meanDiff,
    sharedFavorites: sharedFavorites.slice(0, 6),
    biggestDisagreements,
    moodA,
    moodB,
    verdict: generateClashVerdict(
      compatibility,
      sharedEntries.length,
      biggestDisagreements[0],
      moodMatch
    ),
  };
}
