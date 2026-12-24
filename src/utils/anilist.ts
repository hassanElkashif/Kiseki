import { MOOD_MAP } from '../data/seed';
import type { AniListMedia, CardFormat, MoodStampId, ShowEntry } from '../types';
import { deriveStatus } from './archive';

export const ANILIST_ENDPOINT = 'https://graphql.anilist.co';
const ANILIST_CACHE_KEY = 'kiseki_anilist_cache_v3';
const STALE_CACHE_KEYS = ['kiseki_anilist_cache_v1', 'kiseki_anilist_cache_v2'];
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 6500;

export const SEED_ANILIST_IDS: Record<string, number> = {
  "frieren: beyond journey's end": 154587,
  'cyberpunk: edgerunners': 120377,
};

interface CacheRecord {
  timestamp: number;
  data: AniListMedia;
}

type AniListCacheMap = Record<string, CacheRecord>;

export const MEDIA_FIELDS = `
  id
  title {
    romaji
    english
    native
  }
  coverImage {
    extraLarge
    large
    color
  }
  bannerImage
  episodes
  averageScore
  seasonYear
  genres
  description(asHtml: false)
  studios(isMain: true) {
    nodes {
      name
    }
  }
`;

const ID_MEDIA_QUERY = `
  query ($id: Int) {
    Media(id: $id, type: ANIME) {
      ${MEDIA_FIELDS}
    }
  }
`;

const SINGLE_MEDIA_TV_QUERY = `
  query ($search: String) {
    Page(perPage: 3) {
      media(search: $search, type: ANIME, format: TV, sort: POPULARITY_DESC) {
        ${MEDIA_FIELDS}
      }
    }
  }
`;

const SINGLE_MEDIA_FALLBACK_QUERY = `
  query ($search: String) {
    Page(perPage: 5) {
      media(search: $search, type: ANIME, format_in: [TV, ONA], sort: POPULARITY_DESC) {
        ${MEDIA_FIELDS}
      }
    }
  }
`;

const SEARCH_MEDIA_QUERY = `
  query ($search: String, $perPage: Int) {
    Page(perPage: $perPage) {
      media(search: $search, type: ANIME, sort: POPULARITY_DESC) {
        ${MEDIA_FIELDS}
      }
    }
  }
`;

export function cleanAniListDescription(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function getPreferredAniListTitle(media: AniListMedia): string {
  return media.title.english || media.title.romaji || media.title.native || 'Untitled';
}

export function getSafeHexColor(color?: string | null): string | undefined {
  if (!color) return undefined;
  const trimmed = color.trim();
  return /^#[0-9A-Fa-f]{6}$/.test(trimmed) ? trimmed : undefined;
}

export function mapAniListToShowUpdate(show: ShowEntry, media: AniListMedia): ShowEntry {
  const realEpisodes =
    typeof media.episodes === 'number' && media.episodes > 0
      ? media.episodes
      : show.totalEpisodes;

  const clampedWatched = Math.min(show.episodesWatched, realEpisodes);
  const coverUrl =
    media.coverImage?.extraLarge || media.coverImage?.large || show.imageUrl;
  const bannerUrl =
    media.bannerImage || media.coverImage?.extraLarge || media.coverImage?.large || show.bannerUrl;
  const cleanSynopsis = cleanAniListDescription(media.description);
  const accentColor = getSafeHexColor(media.coverImage?.color) || show.accentColor;
  const studioName = media.studios?.nodes?.[0]?.name || show.studio;
  const scoreOutOfTen =
    typeof media.averageScore === 'number' && media.averageScore > 0
      ? Number((media.averageScore / 10).toFixed(1))
      : show.rating;

  return {
    ...show,
    anilistId: media.id,
    originalTitle: media.title.native || show.originalTitle,
    imageUrl: coverUrl,
    fallbackImageUrl: show.fallbackImageUrl || show.imageUrl,
    bannerUrl,
    accentColor,
    totalEpisodes: realEpisodes,
    episodesWatched: clampedWatched,
    status: deriveStatus(clampedWatched, realEpisodes),
    year: media.seasonYear || show.year,
    rating: scoreOutOfTen,
    studio: studioName,
    genres: media.genres && media.genres.length > 0 ? media.genres.slice(0, 4) : show.genres,
    synopsis: cleanSynopsis || show.synopsis,
  };
}

export function mapAniListToNewShow(
  media: AniListMedia,
  mood: MoodStampId,
  index: number,
  format: CardFormat = 'poster'
): ShowEntry {
  const title = getPreferredAniListTitle(media);
  const totalEpisodes =
    typeof media.episodes === 'number' && media.episodes > 0 ? media.episodes : 12;
  const cleanSynopsis = cleanAniListDescription(media.description);
  const firstSentence = cleanSynopsis.split(/(?<=[.!?])\s+/)[0] || '';
  const coverUrl = media.coverImage?.extraLarge || media.coverImage?.large || undefined;
  const bannerUrl = media.bannerImage || coverUrl;
  const accentColor = getSafeHexColor(media.coverImage?.color);
  const studioName = media.studios?.nodes?.[0]?.name || 'Anime Studio';
  const genres = media.genres?.slice(0, 4) || [];
  const rating =
    typeof media.averageScore === 'number' && media.averageScore > 0
      ? Number((media.averageScore / 10).toFixed(1))
      : 8.5;

  return {
    id: `anilist-${media.id}`,
    index,
    anilistId: media.id,
    title,
    originalTitle: media.title.native || media.title.romaji || title,
    year: media.seasonYear || new Date().getFullYear(),
    kind: 'Anime',
    studio: studioName,
    episodesWatched: 0,
    totalEpisodes,
    minutesPerEpisode: 24,
    status: 'planned',
    mood,
    format,
    imageUrl: coverUrl,
    bannerUrl,
    accentColor,
    synopsis: cleanSynopsis || undefined,
    genres,
    artKey: 'custom',
    quote:
      firstSentence.length > 10 && firstSentence.length <= 130
        ? firstSentence
        : `${media.title.native || title} — added from live archive.`,
    reflection: cleanSynopsis
      ? cleanSynopsis.slice(0, 260)
      : 'Pinned directly from AniList.',
    traits:
      genres.length > 0
        ? genres.slice(0, 3)
        : [MOOD_MAP[mood].shortLabel, 'Anime'],
    streaming: ['AniList Entry'],
    cast: [{ name: studioName, role: 'Studio', initials: studioName.slice(0, 2).toUpperCase() }],
    rating,
    lastUpdated: new Date().toISOString().slice(0, 10),
    isPinnedByUser: true,
  };
}

function readCache(): AniListCacheMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(ANILIST_CACHE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as AniListCacheMap;
  } catch {
    return {};
  }
}

function writeCache(cache: AniListCacheMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ANILIST_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore storage quota errors
  }
}

export function getCachedAniListMedia(searchTitle: string): AniListMedia | null {
  const key = searchTitle.trim().toLowerCase();
  const cache = readCache();
  const hit = cache[key];
  if (!hit) return null;
  if (Date.now() - hit.timestamp > CACHE_TTL_MS) return null;
  return hit.data;
}

function setCachedAniListMedia(searchTitle: string, data: AniListMedia): void {
  const key = searchTitle.trim().toLowerCase();
  const cache = readCache();
  cache[key] = { timestamp: Date.now(), data };
  writeCache(cache);
}

async function postAniList<T>(
  query: string,
  variables: Record<string, unknown>,
  externalSignal?: AbortSignal
): Promise<T | null> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  const forwardAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      globalThis.clearTimeout(timer);
      return null;
    }
    externalSignal.addEventListener('abort', forwardAbort, { once: true });
  }

  try {
    const res = await fetch(ANILIST_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ query, variables }),
      signal: controller.signal,
    });

    if (!res.ok) return null;
    const json = (await res.json()) as { data?: T; errors?: unknown[] };
    if (json.errors || !json.data) return null;
    return json.data;
  } catch {
    return null;
  } finally {
    globalThis.clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', forwardAbort);
    }
  }
}

function clearStaleAniListCaches(): void {
  if (typeof window === 'undefined') return;
  try {
    for (const staleKey of STALE_CACHE_KEYS) {
      window.localStorage.removeItem(staleKey);
    }
  } catch {
    // Ignore storage access errors
  }
}

export async function fetchAniListMediaById(
  id: number,
  cacheKey?: string,
  signal?: AbortSignal
): Promise<AniListMedia | null> {
  const data = await postAniList<{ Media: AniListMedia | null }>(
    ID_MEDIA_QUERY,
    { id },
    signal
  );

  if (data?.Media) {
    const key = cacheKey || getPreferredAniListTitle(data.Media);
    if (key) setCachedAniListMedia(key, data.Media);
    return data.Media;
  }
  return null;
}

export async function fetchAniListMediaBySearch(
  search: string,
  signal?: AbortSignal
): Promise<AniListMedia | null> {
  const cleanSearch = search.trim();
  if (!cleanSearch) return null;

  const targetLower = cleanSearch.toLowerCase();
  const pinnedId = SEED_ANILIST_IDS[targetLower];

  const cached = getCachedAniListMedia(cleanSearch);
  if (cached && (!pinnedId || cached.id === pinnedId)) return cached;

  if (pinnedId) {
    return fetchAniListMediaById(pinnedId, cleanSearch, signal);
  }

  // Prefer main TV series first via Page query so shorts are skipped without 404 errors
  const tvData = await postAniList<{ Page?: { media?: AniListMedia[] } }>(
    SINGLE_MEDIA_TV_QUERY,
    { search: cleanSearch },
    signal
  );

  const tvCandidates = tvData?.Page?.media ?? [];
  if (tvCandidates.length > 0) {
    const exactTv = tvCandidates.find(
      (m) =>
        m.title.english?.toLowerCase() === targetLower ||
        m.title.romaji?.toLowerCase() === targetLower
    );
    const chosenTv = exactTv || tvCandidates[0];
    setCachedAniListMedia(cleanSearch, chosenTv);
    return chosenTv;
  }

  // Fallback for ONA titles (e.g. Cyberpunk: Edgerunners)
  const fallbackData = await postAniList<{ Page?: { media?: AniListMedia[] } }>(
    SINGLE_MEDIA_FALLBACK_QUERY,
    { search: cleanSearch },
    signal
  );

  const candidates = fallbackData?.Page?.media ?? [];
  if (candidates.length === 0) return null;

  const exact = candidates.find(
    (m) =>
      m.title.english?.toLowerCase() === targetLower ||
      m.title.romaji?.toLowerCase() === targetLower
  );
  const chosen = exact || candidates[0];

  setCachedAniListMedia(cleanSearch, chosen);
  return chosen;
}

export interface AniListSearchResult {
  items: AniListMedia[];
  failed: boolean;
}

export async function searchAniListMediaWithStatus(
  query: string,
  perPage = 8,
  signal?: AbortSignal
): Promise<AniListSearchResult> {
  const cleanQuery = query.trim();
  if (cleanQuery.length < 2) return { items: [], failed: false };

  const data = await postAniList<{ Page?: { media?: AniListMedia[] } }>(
    SEARCH_MEDIA_QUERY,
    { search: cleanQuery, perPage },
    signal
  );

  if (!data) {
    return { items: [], failed: !signal?.aborted };
  }

  const list = data.Page?.media ?? [];
  for (const item of list) {
    const preferred = getPreferredAniListTitle(item);
    if (preferred) setCachedAniListMedia(preferred, item);
  }
  return { items: list, failed: false };
}

export async function searchAniListMedia(
  query: string,
  perPage = 8,
  signal?: AbortSignal
): Promise<AniListMedia[]> {
  const res = await searchAniListMediaWithStatus(query, perPage, signal);
  return res.items;
}

export async function hydrateSeedAnimeFromAniList(
  shows: ShowEntry[],
  onHydrated: (showId: string, media: AniListMedia) => void,
  signal?: AbortSignal
): Promise<void> {
  clearStaleAniListCaches();
  const animeTargets = shows.filter((s) => s.kind === 'Anime');

  // Apply cached records synchronously first so UI paints instantaneously
  const uncached: ShowEntry[] = [];
  for (const show of animeTargets) {
    const pinnedId = SEED_ANILIST_IDS[show.title.trim().toLowerCase()];
    const cached = getCachedAniListMedia(show.title);
    const cacheValid = cached && (!pinnedId || cached.id === pinnedId);
    const storedMismatch = Boolean(pinnedId && show.anilistId && show.anilistId !== pinnedId);

    if (cacheValid) {
      onHydrated(show.id, cached);
    } else if (!show.anilistId || storedMismatch) {
      uncached.push(show);
    }
  }

  // Fetch uncached titles politely in small pairs to avoid rate limits
  const concurrency = 2;
  for (let i = 0; i < uncached.length; i += concurrency) {
    if (signal?.aborted) return;
    const chunk = uncached.slice(i, i + concurrency);
    await Promise.all(
      chunk.map(async (show) => {
        const media = await fetchAniListMediaBySearch(show.title, signal);
        if (media && !signal?.aborted) {
          onHydrated(show.id, media);
        }
      })
    );
  }
}
