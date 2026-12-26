import type { AniListMedia, MediaKind, MoodStampId, ShowEntry, TmdbTvDetails, TmdbTvResult } from '../types';
import {
  ANILIST_ENDPOINT,
  MEDIA_FIELDS,
  mapAniListToNewShow,
} from './anilist';
import {
  buildTmdbRequest,
  fetchTmdbExternalIds,
  fetchTmdbTrailer,
  fetchTmdbTvDetails,
  getTmdbApiKey,
  mapTmdbToNewShow,
} from './tmdb';

export type PickMedium = 'anime' | 'kdrama' | 'cdrama' | 'surprise';
export type PickCommitment = 'short' | 'standard' | 'long';

export interface TonightPickFilters {
  medium: PickMedium;
  mood: MoodStampId;
  commitment: PickCommitment;
}

export interface TonightPickResult {
  show: ShowEntry;
  source: 'anilist' | 'tmdb';
}

export const ANILIST_GENRES_BY_MOOD: Record<MoodStampId, string[]> = {
  'melancholic-rain': ['Drama', 'Fantasy'],
  'slow-burn-yearning': ['Romance', 'Drama'],
  'neon-adrenaline': ['Action', 'Sci-Fi'],
  'cozy-solitude': ['Slice of Life'],
  'mind-bender': ['Psychological', 'Mystery', 'Thriller'],
};

export const TMDB_GENRE_IDS_BY_MOOD: Record<MoodStampId, string> = {
  'melancholic-rain': '18',
  'slow-burn-yearning': '18',
  'neon-adrenaline': '10759|10765',
  'cozy-solitude': '35|18',
  'mind-bender': '9648|80',
};

export function getEpisodeBoundsForCommitment(commitment: PickCommitment): {
  min: number;
  max: number | null;
} {
  if (commitment === 'short') return { min: 1, max: 12 };
  if (commitment === 'standard') return { min: 13, max: 24 };
  return { min: 25, max: null };
}

export function resolveEffectiveMedium(
  medium: PickMedium,
  hasTmdbKey: boolean,
  rand = Math.random()
): Exclude<PickMedium, 'surprise'> {
  if (medium !== 'surprise') return medium;
  if (!hasTmdbKey) return 'anime';
  const pool: Exclude<PickMedium, 'surprise'>[] = ['anime', 'kdrama', 'cdrama'];
  return pool[Math.floor(Math.min(0.9999, Math.max(0, rand)) * pool.length)];
}

export function filterCandidatesByCommitment<T>(
  items: T[],
  getEpisodes: (item: T) => number | null | undefined,
  commitment: PickCommitment
): T[] {
  const bounds = getEpisodeBoundsForCommitment(commitment);
  return items.filter((item) => {
    const eps = getEpisodes(item);
    if (typeof eps !== 'number' || eps <= 0) return false;
    if (eps < bounds.min) return false;
    if (bounds.max !== null && eps > bounds.max) return false;
    return true;
  });
}

export function pickRandomExcluding<T>(
  items: T[],
  getId: (item: T) => string,
  excludeIds: string[] = [],
  rand = Math.random()
): T | null {
  if (items.length === 0) return null;
  const excludeSet = new Set(excludeIds);
  const fresh = items.filter((item) => !excludeSet.has(getId(item)));
  const pool = fresh.length > 0 ? fresh : items;
  const idx = Math.floor(Math.min(0.9999, Math.max(0, rand)) * pool.length);
  return pool[idx] ?? null;
}

const ANILIST_DISCOVER_QUERY = `
  query (
    $genreIn: [String],
    $episodesGreater: Int,
    $episodesLesser: Int,
    $page: Int
  ) {
    Page(page: $page, perPage: 25) {
      media(
        type: ANIME,
        format_in: [TV, ONA],
        genre_in: $genreIn,
        episodes_greater: $episodesGreater,
        episodes_lesser: $episodesLesser,
        averageScore_greater: 70,
        isAdult: false,
        sort: [SCORE_DESC, POPULARITY_DESC]
      ) {
        ${MEDIA_FIELDS}
      }
    }
  }
`;

export async function fetchTonightAnimePick(
  filters: TonightPickFilters,
  excludeIds: string[],
  signal?: AbortSignal
): Promise<{ result: TonightPickResult | null; error?: string }> {
  const bounds = getEpisodeBoundsForCommitment(filters.commitment);
  const genreIn = ANILIST_GENRES_BY_MOOD[filters.mood];
  const randomPage = Math.random() < 0.55 ? 1 : 2;

  const queryAniList = async (page: number): Promise<AniListMedia[] | null> => {
    try {
      const res = await fetch(ANILIST_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          query: ANILIST_DISCOVER_QUERY,
          variables: {
            genreIn,
            episodesGreater: bounds.min - 1,
            episodesLesser: bounds.max !== null ? bounds.max + 1 : undefined,
            page,
          },
        }),
        signal,
      });
      if (!res.ok) return null;
      const json = (await res.json()) as {
        data?: { Page?: { media?: AniListMedia[] } };
        errors?: unknown[];
      };
      if (json.errors || !json.data) return null;
      return json.data.Page?.media ?? [];
    } catch {
      return null;
    }
  };

  let mediaList = await queryAniList(randomPage);
  if ((!mediaList || mediaList.length === 0) && randomPage !== 1) {
    mediaList = await queryAniList(1);
  }

  if (!mediaList) {
    return { result: null, error: 'Could not reach AniList right now. Try again in a moment.' };
  }
  if (mediaList.length === 0) {
    return {
      result: null,
      error: 'No anime matched that exact mood and length. Try another commitment.',
    };
  }

  const picked = pickRandomExcluding(
    mediaList,
    (m) => `anilist-${m.id}`,
    excludeIds
  );
  if (!picked) {
    return { result: null, error: 'No fresh anime recommendation found.' };
  }

  const show = mapAniListToNewShow(picked, filters.mood, 1, 'poster');
  return { result: { show, source: 'anilist' } };
}

export async function fetchTonightDramaPick(
  medium: 'kdrama' | 'cdrama',
  filters: TonightPickFilters,
  excludeIds: string[],
  signal?: AbortSignal
): Promise<{ result: TonightPickResult | null; error?: string }> {
  const apiKey = getTmdbApiKey();
  if (!apiKey) {
    return {
      result: null,
      error: 'TMDB API key is not configured for drama discovery. Try Anime or Surprise Me.',
    };
  }

  const origCountry = medium === 'kdrama' ? 'KR' : 'CN';
  const expectedKind: MediaKind = medium === 'kdrama' ? 'K-Drama' : 'C-Drama';
  const withGenres = TMDB_GENRE_IDS_BY_MOOD[filters.mood];
  const discoverPage = Math.random() < 0.55 ? 1 : 2;

  const fetchDiscover = async (page: number): Promise<TmdbTvResult[] | null> => {
    const req = buildTmdbRequest(
      '/discover/tv',
      {
        with_origin_country: origCountry,
        with_genres: withGenres,
        sort_by: 'vote_average.desc',
        'vote_count.gte': medium === 'kdrama' ? 60 : 25,
        language: 'en-US',
        include_adult: 'false',
        page,
      },
      apiKey
    );

    try {
      const res = await fetch(req.url, { headers: req.headers, signal });
      if (!res.ok) return null;
      const json = (await res.json()) as { results?: TmdbTvResult[] };
      return json.results ?? [];
    } catch {
      return null;
    }
  };

  let rawResults = await fetchDiscover(discoverPage);
  if ((!rawResults || rawResults.length === 0) && discoverPage !== 1) {
    rawResults = await fetchDiscover(1);
  }
  if (!rawResults) {
    return { result: null, error: 'Could not reach TMDB right now. Try again shortly.' };
  }

  const withPosters = rawResults.filter((item) => Boolean(item.poster_path));
  const pool = withPosters.length > 0 ? withPosters : rawResults;
  if (pool.length === 0) {
    return { result: null, error: `No ${expectedKind} matched those filters.` };
  }

  // Shuffle top pool slightly and inspect up to 6 candidates to respect episode commitment
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  const excludeSet = new Set(excludeIds);
  const prioritized = [
    ...shuffled.filter((item) => !excludeSet.has(`tmdb-${item.id}`)),
    ...shuffled.filter((item) => excludeSet.has(`tmdb-${item.id}`)),
  ].slice(0, 8);

  const detailsList = await Promise.all(
    prioritized.map((cand) => fetchTmdbTvDetails(cand.id, signal))
  );
  const validDetails = detailsList.filter((d): d is TmdbTvDetails => Boolean(d));

  const commitmentMatched = filterCandidatesByCommitment(
    validDetails,
    (d) => d.number_of_episodes,
    filters.commitment
  );

  const chosen = pickRandomExcluding(
    commitmentMatched.length > 0 ? commitmentMatched : validDetails,
    (d) => `tmdb-${d.id}`,
    excludeIds
  );

  if (!chosen) {
    return { result: null, error: `No ${expectedKind} details could be loaded.` };
  }

  const [ext, trailer] = await Promise.all([
    fetchTmdbExternalIds(chosen.id, 'tv', signal),
    fetchTmdbTrailer(chosen.id, 'tv', signal),
  ]);

  const mapped = mapTmdbToNewShow(chosen, filters.mood, 1, 'poster');
  const enriched: ShowEntry = {
    ...mapped,
    kind: expectedKind,
    imdbId: ext?.imdbId,
    trailer: trailer || undefined,
    mediaType: 'tv',
  };

  return { result: { show: enriched, source: 'tmdb' } };
}

export async function fetchTonightsPick(
  filters: TonightPickFilters,
  excludeIds: string[] = [],
  signal?: AbortSignal
): Promise<{ result: TonightPickResult | null; error?: string }> {
  const effective = resolveEffectiveMedium(filters.medium, Boolean(getTmdbApiKey()));
  if (effective === 'anime') {
    return fetchTonightAnimePick(filters, excludeIds, signal);
  }
  return fetchTonightDramaPick(effective, filters, excludeIds, signal);
}
