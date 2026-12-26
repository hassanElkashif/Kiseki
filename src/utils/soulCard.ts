import { MOOD_MAP } from '../data/seed';
import type { MediaKind, MoodStampId, ShowEntry } from '../types';
import type { AniListCollectionEntry } from './anilist';
import { deriveMoodFromGenres, getPreferredAniListTitle, getSafeHexColor } from './anilist';
import { calculateMoodDNA } from './archive';

export interface SoulCardTopTitle {
  title: string;
  subtitle: string;
  rating: number;
  kind: MediaKind;
  imageUrl?: string;
  fallbackImageUrl?: string;
  accentHex: string;
}

export interface SoulCardSplit {
  animeCount: number;
  dramaCount: number;
  animePercent: number;
  dramaPercent: number;
}

export interface SoulCardData {
  ownerLabel: string;
  sourceLabel: string;
  dominantMoodId: MoodStampId;
  dominantMoodLabel: string;
  dominantMoodJp: string;
  primaryHex: string;
  secondaryHex: string;
  tertiaryHex: string;
  split: SoulCardSplit;
  totalShows: number;
  totalEpisodesWatched: number;
  totalHoursWatched: number;
  topGenres: string[];
  topTitles: SoulCardTopTitle[];
  roastLine: string;
  shareUrl: string;
}

export interface QuickPickPreset {
  id: string;
  title: string;
  originalTitle: string;
  kind: MediaKind;
  year: number;
  mood: MoodStampId;
  genres: string[];
  episodes: number;
  rating: number;
  accentHex: string;
  minutesPerEpisode: number;
}

export const QUICK_PICK_PRESETS: QuickPickPreset[] = [
  {
    id: 'pick-frieren',
    title: "Frieren: Beyond Journey's End",
    originalTitle: '葬送のフリーレン',
    kind: 'Anime',
    year: 2023,
    mood: 'melancholic-rain',
    genres: ['Fantasy', 'Adventure', 'Drama'],
    episodes: 28,
    rating: 9.8,
    accentHex: '#94A3D8',
    minutesPerEpisode: 24,
  },
  {
    id: 'pick-edgerunners',
    title: 'Cyberpunk: Edgerunners',
    originalTitle: 'サイバーパンク エッジランナーズ',
    kind: 'Anime',
    year: 2022,
    mood: 'neon-adrenaline',
    genres: ['Action', 'Sci-Fi', 'Thriller'],
    episodes: 10,
    rating: 9.2,
    accentHex: '#A78BFA',
    minutesPerEpisode: 25,
  },
  {
    id: 'pick-monster',
    title: 'Monster',
    originalTitle: 'モンスター',
    kind: 'Anime',
    year: 2004,
    mood: 'mind-bender',
    genres: ['Psychological', 'Mystery', 'Thriller'],
    episodes: 74,
    rating: 9.5,
    accentHex: '#C9A87C',
    minutesPerEpisode: 24,
  },
  {
    id: 'pick-violet',
    title: 'Violet Evergarden',
    originalTitle: 'ヴァイオレット・エヴァーガーデン',
    kind: 'Anime',
    year: 2018,
    mood: 'melancholic-rain',
    genres: ['Drama', 'Fantasy', 'Slice of Life'],
    episodes: 13,
    rating: 9.6,
    accentHex: '#94A3D8',
    minutesPerEpisode: 24,
  },
  {
    id: 'pick-aot',
    title: 'Attack on Titan',
    originalTitle: '進撃の巨人',
    kind: 'Anime',
    year: 2013,
    mood: 'mind-bender',
    genres: ['Action', 'Drama', 'Mystery'],
    episodes: 89,
    rating: 9.7,
    accentHex: '#C9A87C',
    minutesPerEpisode: 24,
  },
  {
    id: 'pick-nana',
    title: 'NANA',
    originalTitle: 'ナナ',
    kind: 'Anime',
    year: 2006,
    mood: 'slow-burn-yearning',
    genres: ['Drama', 'Romance', 'Music'],
    episodes: 47,
    rating: 9.3,
    accentHex: '#C49BB8',
    minutesPerEpisode: 24,
  },
  {
    id: 'pick-mushishi',
    title: 'Mushishi',
    originalTitle: '蟲師',
    kind: 'Anime',
    year: 2005,
    mood: 'cozy-solitude',
    genres: ['Slice of Life', 'Mystery', 'Supernatural'],
    episodes: 26,
    rating: 9.5,
    accentHex: '#A8B8A2',
    minutesPerEpisode: 24,
  },
  {
    id: 'pick-cloy',
    title: 'Crash Landing on You',
    originalTitle: '사랑의 불시착',
    kind: 'K-Drama',
    year: 2019,
    mood: 'slow-burn-yearning',
    genres: ['Romance', 'Drama', 'Comedy'],
    episodes: 16,
    rating: 9.1,
    accentHex: '#C49BB8',
    minutesPerEpisode: 70,
  },
  {
    id: 'pick-liberation',
    title: 'My Liberation Notes',
    originalTitle: '나의 해방일지',
    kind: 'K-Drama',
    year: 2022,
    mood: 'cozy-solitude',
    genres: ['Drama', 'Slice of Life', 'Romance'],
    episodes: 16,
    rating: 9.3,
    accentHex: '#A8B8A2',
    minutesPerEpisode: 65,
  },
  {
    id: 'pick-secret-affair',
    title: 'Secret Love Affair',
    originalTitle: '밀회',
    kind: 'K-Drama',
    year: 2014,
    mood: 'slow-burn-yearning',
    genres: ['Romance', 'Drama', 'Music'],
    episodes: 16,
    rating: 9.4,
    accentHex: '#C49BB8',
    minutesPerEpisode: 64,
  },
  {
    id: 'pick-signal',
    title: 'Signal',
    originalTitle: '시그널',
    kind: 'K-Drama',
    year: 2016,
    mood: 'mind-bender',
    genres: ['Mystery', 'Thriller', 'Sci-Fi'],
    episodes: 16,
    rating: 9.2,
    accentHex: '#C9A87C',
    minutesPerEpisode: 65,
  },
  {
    id: 'pick-rational',
    title: 'The Rational Life',
    originalTitle: '理智派生活',
    kind: 'C-Drama',
    year: 2021,
    mood: 'cozy-solitude',
    genres: ['Romance', 'Drama', 'Slice of Life'],
    episodes: 35,
    rating: 8.7,
    accentHex: '#A8B8A2',
    minutesPerEpisode: 45,
  },
];

export function computeMediumSplit(items: Array<{ kind: MediaKind }>): SoulCardSplit {
  let animeCount = 0;
  let dramaCount = 0;

  for (const item of items) {
    if (item.kind === 'Anime') animeCount += 1;
    else if (item.kind === 'K-Drama' || item.kind === 'C-Drama') dramaCount += 1;
  }

  const total = animeCount + dramaCount;
  if (total === 0) {
    return { animeCount: 0, dramaCount: 0, animePercent: 50, dramaPercent: 50 };
  }
  const animePercent = Math.round((animeCount / total) * 100);
  return {
    animeCount,
    dramaCount,
    animePercent,
    dramaPercent: 100 - animePercent,
  };
}

export function extractTopGenresFromLists(genreLists: Array<string[] | undefined>, limit = 3): string[] {
  const counts = new Map<string, { label: string; count: number }>();
  for (const list of genreLists) {
    if (!list) continue;
    for (const raw of list) {
      const label = raw.trim();
      if (!label) continue;
      const key = label.toLowerCase();
      const hit = counts.get(key);
      if (hit) hit.count += 1;
      else counts.set(key, { label, count: 1 });
    }
  }
  return Array.from(counts.values())
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .slice(0, limit)
    .map((entry) => entry.label);
}

const ROAST_BY_MOOD: Record<MoodStampId, string[]> = {
  'melancholic-rain': [
    'You treat fictional grief like a weighted blanket and call it "pacing."',
    'Half your watchlist requires tissues and a 2am stare at the ceiling.',
  ],
  'slow-burn-yearning': [
    'Two characters making eye contact for 45 minutes counts as action to you.',
    'You reject happy endings unless everyone suffers elegantly first.',
  ],
  'neon-adrenaline': [
    'Your resting heart rate only drops when a city skyline explodes.',
    'Quiet dialogue makes you check how many minutes are left in the episode.',
  ],
  'cozy-solitude': [
    'You chase peace through fictional characters who actually finish their tea.',
    'Your comfort zone is a slow pan over rain on glass and zero plot urgency.',
  ],
  'mind-bender': [
    'You do not enjoy a show unless it gaslights you for six episodes straight.',
    'You call every confusing twist "layered" and trust zero narrators.',
  ],
};

export function generateTasteRoast(
  dominantMood: MoodStampId,
  topGenres: string[],
  split: SoulCardSplit,
  totalEpisodes: number
): string {
  const g1 = topGenres[0]?.toLowerCase() || '';
  const g2 = topGenres[1]?.toLowerCase() || '';

  if (split.animePercent >= 95 && totalEpisodes >= 500) {
    return `${totalEpisodes.toLocaleString()} episodes deep and still swearing "one more before bed."`;
  }
  if (split.dramaPercent >= 75) {
    return 'Subscribed to slow glances, rain umbrellas, and dangerously good OSTs.';
  }
  if (g1 === 'psychological' || g2 === 'psychological') {
    return 'Allergic to simple happiness; only trusts trauma with a good soundtrack.';
  }
  if (g1 === 'romance' && g2 === 'drama') {
    return 'Powered by unspoken confessions and episodes that end on a brutal cliffhanger.';
  }
  if (g1 === 'action' && g2 === 'sci-fi') {
    return 'You measure character growth in budget per frame and shattered neon.';
  }
  if (g1 === 'slice of life') {
    return 'You binge plots where nothing happens just to feel slightly less perceived.';
  }
  if (g1 === 'mystery' || g1 === 'thriller') {
    return 'Your browser history is 40% episode explanations and 60% trust issues.';
  }

  const options = ROAST_BY_MOOD[dominantMood] || ROAST_BY_MOOD['melancholic-rain'];
  const idx = Math.abs(totalEpisodes + topGenres.join('').length) % options.length;
  return options[idx];
}

export function buildSoulCardDataFromShows(
  shows: ShowEntry[],
  ownerLabel = 'My Archive'
): SoulCardData {
  const dna = calculateMoodDNA(shows);
  const firstMood = dna[0] ? MOOD_MAP[dna[0].id] : MOOD_MAP['melancholic-rain'];
  const secondMood = dna[1] && dna[1].count > 0 ? MOOD_MAP[dna[1].id] : MOOD_MAP['slow-burn-yearning'];
  const thirdMood = dna[2] && dna[2].count > 0 ? MOOD_MAP[dna[2].id] : MOOD_MAP['neon-adrenaline'];

  const split = computeMediumSplit(shows);
  let totalEpisodesWatched = 0;
  let totalMinutes = 0;
  for (const s of shows) {
    const eps = Math.max(0, s.episodesWatched || 0);
    totalEpisodesWatched += eps;
    totalMinutes += eps * Math.max(1, s.minutesPerEpisode || 24);
  }

  const topGenres = extractTopGenresFromLists(
    shows.map((s) => (s.genres && s.genres.length > 0 ? s.genres : s.traits)),
    3
  );

  const ranked = [...shows]
    .sort((a, b) => {
      const heroBoostA = a.isFavoriteHero ? 1 : 0;
      const heroBoostB = b.isFavoriteHero ? 1 : 0;
      if (heroBoostB !== heroBoostA) return heroBoostB - heroBoostA;
      return b.rating - a.rating || b.episodesWatched - a.episodesWatched;
    })
    .slice(0, 5);

  const topTitles: SoulCardTopTitle[] = ranked.map((s) => ({
    title: s.title,
    subtitle: `${s.kind} · ${s.year}`,
    rating: s.rating,
    kind: s.kind,
    imageUrl: s.imageUrl,
    fallbackImageUrl: s.fallbackImageUrl,
    accentHex: s.accentColor || MOOD_MAP[s.mood].accentHex,
  }));

  const roastLine = generateTasteRoast(
    firstMood.id,
    topGenres,
    split,
    totalEpisodesWatched
  );

  return {
    ownerLabel,
    sourceLabel: 'Personal Archive',
    dominantMoodId: firstMood.id,
    dominantMoodLabel: firstMood.label,
    dominantMoodJp: firstMood.jpLabel,
    primaryHex: firstMood.accentHex,
    secondaryHex: secondMood.accentHex,
    tertiaryHex: thirdMood.accentHex,
    split,
    totalShows: shows.length,
    totalEpisodesWatched,
    totalHoursWatched: Math.round(totalMinutes / 60),
    topGenres,
    topTitles,
    roastLine,
    shareUrl: 'kiseki.archive',
  };
}

export function buildSoulCardDataFromAniList(
  userName: string,
  entries: AniListCollectionEntry[]
): SoulCardData {
  const moodCounts = new Map<MoodStampId, number>();
  let totalEpisodesWatched = 0;

  for (const entry of entries) {
    const mood = deriveMoodFromGenres(entry.media.genres);
    moodCounts.set(mood, (moodCounts.get(mood) ?? 0) + 1);
    const eps =
      entry.status === 'COMPLETED' && entry.media.episodes
        ? entry.media.episodes
        : Math.max(0, entry.progress ?? 0);
    totalEpisodesWatched += eps;
  }

  const orderedMoods = Array.from(moodCounts.entries()).sort((a, b) => b[1] - a[1]);
  const firstMood = MOOD_MAP[orderedMoods[0]?.[0] || 'melancholic-rain'];
  const secondMood = MOOD_MAP[orderedMoods[1]?.[0] || 'neon-adrenaline'];
  const thirdMood = MOOD_MAP[orderedMoods[2]?.[0] || 'slow-burn-yearning'];

  const topGenres = extractTopGenresFromLists(
    entries.map((e) => e.media.genres ?? undefined),
    3
  );

  const ranked = [...entries]
    .sort((a, b) => {
      const scoreDiff = (b.score ?? 0) - (a.score ?? 0);
      if (scoreDiff !== 0) return scoreDiff;
      return (b.media.averageScore ?? 0) - (a.media.averageScore ?? 0);
    })
    .slice(0, 5);

  const topTitles: SoulCardTopTitle[] = ranked.map((e) => {
    const mood = deriveMoodFromGenres(e.media.genres);
    const ratingVal =
      e.score && e.score > 0
        ? Number(e.score.toFixed(1))
        : e.media.averageScore
          ? Number((e.media.averageScore / 10).toFixed(1))
          : 0;
    return {
      title: getPreferredAniListTitle(e.media),
      subtitle: `Anime · ${e.media.seasonYear || 'TV'}`,
      rating: ratingVal,
      kind: 'Anime',
      imageUrl: e.media.coverImage?.extraLarge || e.media.coverImage?.large || undefined,
      accentHex: getSafeHexColor(e.media.coverImage?.color) || MOOD_MAP[mood].accentHex,
    };
  });

  const split: SoulCardSplit = {
    animeCount: entries.length,
    dramaCount: 0,
    animePercent: 100,
    dramaPercent: 0,
  };

  return {
    ownerLabel: `@${userName.replace(/^@/, '')}`,
    sourceLabel: 'AniList Public List',
    dominantMoodId: firstMood.id,
    dominantMoodLabel: firstMood.label,
    dominantMoodJp: firstMood.jpLabel,
    primaryHex: firstMood.accentHex,
    secondaryHex: secondMood.accentHex,
    tertiaryHex: thirdMood.accentHex,
    split,
    totalShows: entries.length,
    totalEpisodesWatched,
    totalHoursWatched: Math.round((totalEpisodesWatched * 24) / 60),
    topGenres,
    topTitles,
    roastLine: generateTasteRoast(firstMood.id, topGenres, split, totalEpisodesWatched),
    shareUrl: `anilist.co/user/${userName.replace(/^@/, '')}`,
  };
}

export function buildSoulCardDataFromPicks(picks: QuickPickPreset[]): SoulCardData {
  const moodCounts = new Map<MoodStampId, number>();
  let totalEpisodesWatched = 0;
  let totalMinutes = 0;

  for (const p of picks) {
    moodCounts.set(p.mood, (moodCounts.get(p.mood) ?? 0) + 1);
    totalEpisodesWatched += p.episodes;
    totalMinutes += p.episodes * p.minutesPerEpisode;
  }

  const orderedMoods = Array.from(moodCounts.entries()).sort((a, b) => b[1] - a[1]);
  const firstMood = MOOD_MAP[orderedMoods[0]?.[0] || 'melancholic-rain'];
  const secondMood = MOOD_MAP[orderedMoods[1]?.[0] || 'slow-burn-yearning'];
  const thirdMood = MOOD_MAP[orderedMoods[2]?.[0] || 'neon-adrenaline'];

  const split = computeMediumSplit(picks);
  const topGenres = extractTopGenresFromLists(
    picks.map((p) => p.genres),
    3
  );

  const topTitles: SoulCardTopTitle[] = picks.map((p) => ({
    title: p.title,
    subtitle: `${p.kind} · ${p.year}`,
    rating: p.rating,
    kind: p.kind,
    accentHex: p.accentHex,
  }));

  return {
    ownerLabel: '3-Pick Snapshot',
    sourceLabel: 'Quick Taste Card',
    dominantMoodId: firstMood.id,
    dominantMoodLabel: firstMood.label,
    dominantMoodJp: firstMood.jpLabel,
    primaryHex: firstMood.accentHex,
    secondaryHex: secondMood.accentHex,
    tertiaryHex: thirdMood.accentHex,
    split,
    totalShows: picks.length,
    totalEpisodesWatched,
    totalHoursWatched: Math.round(totalMinutes / 60),
    topGenres,
    topTitles,
    roastLine: generateTasteRoast(firstMood.id, topGenres, split, totalEpisodesWatched),
    shareUrl: 'kiseki.archive',
  };
}

export function formatSoulCardShareText(card: SoulCardData): string {
  const titles = card.topTitles.slice(0, 3).map((t) => t.title).join(' · ');
  const splitText =
    card.split.dramaCount > 0
      ? `${card.split.animePercent}% Anime / ${card.split.dramaPercent}% Drama`
      : `100% Anime`;
  return [
    `KISEKI SOUL CARD — ${card.ownerLabel}`,
    `Aura: ${card.dominantMoodLabel} (${card.dominantMoodJp})`,
    `Split: ${splitText} · ${card.totalEpisodesWatched.toLocaleString()} episodes (${card.totalHoursWatched}h)`,
    titles ? `Top picks: ${titles}` : null,
    `"${card.roastLine}"`,
  ]
    .filter(Boolean)
    .join('\n');
}
