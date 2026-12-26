import { MOOD_MAP } from '../data/seed';
import type { AniListMedia, CardFormat, MoodStampId, ShowEntry, WatchStatus } from '../types';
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
  trailer {
    id
    site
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
      : undefined;
  const hasUserRating =
    typeof show.rating === 'number' && Number.isFinite(show.rating) && show.rating > 0;
  const nextRating = hasUserRating ? show.rating : (scoreOutOfTen ?? show.rating);

  const derivedStatus = deriveStatus(clampedWatched, realEpisodes);
  let nextStatus: WatchStatus = show.status || derivedStatus;
  if (show.status !== 'paused' && show.status !== 'dropped') {
    const completedChanged =
      (realEpisodes > 0 && clampedWatched >= realEpisodes && show.status !== 'completed') ||
      (show.status === 'completed' && clampedWatched < realEpisodes);
    if (!show.status || completedChanged) {
      nextStatus = derivedStatus;
    }
  }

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
    status: nextStatus,
    year: media.seasonYear || show.year,
    rating: nextRating,
    studio: studioName,
    genres: media.genres && media.genres.length > 0 ? media.genres.slice(0, 4) : show.genres,
    synopsis: cleanSynopsis || show.synopsis,
    trailer:
      media.trailer?.id && media.trailer?.site
        ? { site: media.trailer.site, key: media.trailer.id }
        : show.trailer,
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
    trailer:
      media.trailer?.id && media.trailer?.site
        ? { site: media.trailer.site, key: media.trailer.id }
        : undefined,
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

export function shouldHydrateAnime(show: ShowEntry, force = false): boolean {
  if (show.kind !== 'Anime') return false;
  if (force) return true;
  const pinnedId = SEED_ANILIST_IDS[show.title.trim().toLowerCase()];
  const storedMismatch = Boolean(pinnedId && show.anilistId && show.anilistId !== pinnedId);
  if (storedMismatch) return true;
  const hasValidArtwork = Boolean(show.imageUrl && show.imageUrl.trim().length > 0);
  if (show.anilistId && hasValidArtwork) return false;
  return true;
}

export async function hydrateSeedAnimeFromAniList(
  shows: ShowEntry[],
  onHydrated: (showId: string, media: AniListMedia) => void,
  signal?: AbortSignal,
  options?: { force?: boolean }
): Promise<void> {
  clearStaleAniListCaches();
  const force = Boolean(options?.force);
  const animeTargets = shows.filter((s) => shouldHydrateAnime(s, force));
  if (animeTargets.length === 0) return;

  // Apply cached records synchronously first so UI paints instantaneously
  const uncached: ShowEntry[] = [];
  for (const show of animeTargets) {
    const pinnedId = SEED_ANILIST_IDS[show.title.trim().toLowerCase()];
    const cached = getCachedAniListMedia(show.title);
    const cacheValid = cached && (!pinnedId || cached.id === pinnedId);
    const storedMismatch = Boolean(pinnedId && show.anilistId && show.anilistId !== pinnedId);

    if (cacheValid && !force) {
      onHydrated(show.id, cached);
    } else if (!show.anilistId || storedMismatch || force) {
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

export type AniListListStatus =
  | 'CURRENT'
  | 'COMPLETED'
  | 'PLANNING'
  | 'PAUSED'
  | 'DROPPED'
  | 'REPEATING';

export interface AniListCollectionEntry {
  id: number;
  status: AniListListStatus | string | null;
  progress: number | null;
  score: number | null;
  updatedAt?: number | null;
  media: AniListMedia;
}

export interface AniListCollectionResponse {
  MediaListCollection: {
    user?: {
      id: number;
      name: string;
    } | null;
    lists: {
      name: string;
      status: string | null;
      isCustomList?: boolean | null;
      entries: AniListCollectionEntry[];
    }[];
  } | null;
}

const USER_LIST_COLLECTION_QUERY = `
  query ($userName: String) {
    MediaListCollection(userName: $userName, type: ANIME) {
      user {
        id
        name
      }
      lists {
        name
        status
        isCustomList
        entries {
          id
          status
          progress
          score(format: POINT_10_DECIMAL)
          updatedAt
          media {
            ${MEDIA_FIELDS}
          }
        }
      }
    }
  }
`;

export function mapAniListStatusToWatchStatus(status?: string | null): WatchStatus | null {
  switch (status) {
    case 'CURRENT':
    case 'REPEATING':
      return 'watching';
    case 'COMPLETED':
      return 'completed';
    case 'PLANNING':
      return 'planned';
    case 'PAUSED':
      return 'paused';
    case 'DROPPED':
      return 'dropped';
    default:
      return null;
  }
}

export function deriveMoodFromGenres(genres?: string[] | null): MoodStampId {
  const normalized = (genres ?? []).map((g) => g.toLowerCase());
  if (
    normalized.some((g) =>
      ['psychological', 'mystery', 'thriller', 'horror'].includes(g)
    )
  ) {
    return 'mind-bender';
  }
  if (
    normalized.some((g) =>
      ['action', 'mecha', 'sports', 'sci-fi'].includes(g)
    )
  ) {
    return 'neon-adrenaline';
  }
  if (normalized.some((g) => g === 'romance')) {
    return 'slow-burn-yearning';
  }
  if (
    normalized.some((g) =>
      ['slice of life', 'comedy', 'music'].includes(g)
    )
  ) {
    return 'cozy-solitude';
  }
  return 'melancholic-rain';
}

export type AniListCollectionFetchResult =
  | {
      ok: true;
      userName: string;
      entries: AniListCollectionEntry[];
    }
  | {
      ok: false;
      errorKind: 'invalid' | 'not_found' | 'private' | 'rate_limit' | 'network';
      message: string;
    };

export async function fetchAniListUserCollection(
  rawUserName: string,
  signal?: AbortSignal
): Promise<AniListCollectionFetchResult> {
  const cleanName = rawUserName.trim().replace(/^@/, '');
  if (!cleanName) {
    return {
      ok: false,
      errorKind: 'invalid',
      message: 'Enter an AniList username to import.',
    };
  }

  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), 10000);
  const forwardAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) {
      globalThis.clearTimeout(timer);
      return {
        ok: false,
        errorKind: 'network',
        message: 'Import cancelled.',
      };
    }
    signal.addEventListener('abort', forwardAbort, { once: true });
  }

  try {
    const res = await fetch(ANILIST_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        query: USER_LIST_COLLECTION_QUERY,
        variables: { userName: cleanName },
      }),
      signal: controller.signal,
    });

    const json = (await res.json().catch(() => null)) as {
      data?: AniListCollectionResponse;
      errors?: { message?: string; status?: number }[];
    } | null;

    const firstErrorMsg = json?.errors?.[0]?.message || '';
    const firstErrorStatus = json?.errors?.[0]?.status;

    if (res.status === 429 || firstErrorStatus === 429) {
      return {
        ok: false,
        errorKind: 'rate_limit',
        message: 'AniList rate limit reached. Wait a few seconds and try again.',
      };
    }

    if (
      res.status === 404 ||
      firstErrorStatus === 404 ||
      /user not found|not found/i.test(firstErrorMsg)
    ) {
      return {
        ok: false,
        errorKind: 'not_found',
        message: `User "${cleanName}" was not found on AniList.`,
      };
    }

    if (
      res.status === 403 ||
      firstErrorStatus === 403 ||
      /private/i.test(firstErrorMsg)
    ) {
      return {
        ok: false,
        errorKind: 'private',
        message: `"${cleanName}" has a private AniList profile.`,
      };
    }

    if (!res.ok || (json?.errors && json.errors.length > 0)) {
      return {
        ok: false,
        errorKind: 'network',
        message: firstErrorMsg || `AniList returned an error (${res.status}).`,
      };
    }

    const collection = json?.data?.MediaListCollection;
    if (!collection) {
      return {
        ok: false,
        errorKind: 'not_found',
        message: `Could not load a public anime list for "${cleanName}".`,
      };
    }

    // Flatten non-custom lists first (falling back to all lists) and deduplicate by media.id
    const primaryLists = collection.lists.filter((l) => !l.isCustomList);
    const sourceLists = primaryLists.length > 0 ? primaryLists : collection.lists;
    const entriesByMediaId = new Map<number, AniListCollectionEntry>();

    for (const list of sourceLists) {
      for (const entry of list.entries ?? []) {
        if (!entry?.media?.id) continue;
        const normalizedEntry: AniListCollectionEntry = {
          ...entry,
          status: entry.status || list.status || null,
        };
        const existing = entriesByMediaId.get(entry.media.id);
        if (!existing) {
          entriesByMediaId.set(entry.media.id, normalizedEntry);
        } else {
          const nextProgress = normalizedEntry.progress ?? 0;
          const prevProgress = existing.progress ?? 0;
          if (nextProgress > prevProgress) {
            entriesByMediaId.set(entry.media.id, normalizedEntry);
          }
        }
      }
    }

    const entries = Array.from(entriesByMediaId.values());
    if (entries.length === 0) {
      return {
        ok: false,
        errorKind: 'private',
        message: `"${cleanName}" has no visible anime entries to import.`,
      };
    }

    return {
      ok: true,
      userName: collection.user?.name || cleanName,
      entries,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return {
        ok: false,
        errorKind: 'network',
        message: 'AniList request timed out. Please try again.',
      };
    }
    return {
      ok: false,
      errorKind: 'network',
      message: 'Could not reach AniList. Check your connection and try again.',
    };
  } finally {
    globalThis.clearTimeout(timer);
    if (signal) {
      signal.removeEventListener('abort', forwardAbort);
    }
  }
}

export interface AniListImportMergeResult {
  shows: ShowEntry[];
  added: number;
  updated: number;
  skipped: number;
  sampleTitles: string[];
}

export function mergeAniListCollectionIntoShows(
  existingShows: ShowEntry[],
  entries: AniListCollectionEntry[],
  todayIso = new Date().toISOString().slice(0, 10)
): AniListImportMergeResult {
  const nextShows = [...existingShows];
  let added = 0;
  let updated = 0;
  let skipped = 0;
  const sampleTitles: string[] = [];

  // Deduplicate incoming entries by media.id
  const uniqueMap = new Map<number, AniListCollectionEntry>();
  for (const entry of entries) {
    if (!entry?.media?.id) {
      skipped += 1;
      continue;
    }
    const existingEntry = uniqueMap.get(entry.media.id);
    if (!existingEntry || (entry.progress ?? 0) >= (existingEntry.progress ?? 0)) {
      uniqueMap.set(entry.media.id, entry);
    }
  }

  for (const entry of uniqueMap.values()) {
    const mappedStatus = mapAniListStatusToWatchStatus(entry.status);
    if (!mappedStatus) {
      skipped += 1;
      continue;
    }

    const media = entry.media;
    const rawTitleCandidates = [
      media.title.english,
      media.title.romaji,
      media.title.native,
    ]
      .filter((t): t is string => Boolean(t && t.trim()))
      .map((t) => t.trim().toLowerCase());

    // Match only Anime entries so TMDB K-Drama/C-Drama entries are never overwritten
    const matchIdx = nextShows.findIndex((show) => {
      if (show.kind !== 'Anime') return false;
      if (show.anilistId && show.anilistId === media.id) return true;
      const showTitleLower = show.title.trim().toLowerCase();
      return rawTitleCandidates.includes(showTitleLower);
    });

    const userScore =
      typeof entry.score === 'number' && entry.score > 0
        ? Number(Math.min(10, Math.max(0.5, entry.score)).toFixed(1))
        : null;

    const progressRaw =
      typeof entry.progress === 'number' && entry.progress >= 0
        ? Math.floor(entry.progress)
        : 0;

    if (matchIdx !== -1) {
      const existing = nextShows[matchIdx];
      const realTotal =
        typeof media.episodes === 'number' && media.episodes > 0
          ? media.episodes
          : Math.max(existing.totalEpisodes, progressRaw, 1);

      const nextWatched =
        mappedStatus === 'completed'
          ? realTotal
          : Math.min(realTotal, Math.max(0, progressRaw));

      const coverUrl =
        media.coverImage?.extraLarge || media.coverImage?.large || existing.imageUrl;
      const bannerUrl =
        media.bannerImage || media.coverImage?.extraLarge || media.coverImage?.large || existing.bannerUrl;
      const accentColor = getSafeHexColor(media.coverImage?.color) || existing.accentColor;
      const cleanSynopsis = cleanAniListDescription(media.description);

      nextShows[matchIdx] = {
        ...existing,
        anilistId: media.id,
        originalTitle: media.title.native || existing.originalTitle,
        imageUrl: coverUrl,
        fallbackImageUrl: existing.fallbackImageUrl || existing.imageUrl,
        bannerUrl,
        accentColor,
        totalEpisodes: realTotal,
        episodesWatched: nextWatched,
        status: mappedStatus,
        year: media.seasonYear || existing.year,
        rating: userScore ?? existing.rating,
        studio: media.studios?.nodes?.[0]?.name || existing.studio,
        genres: media.genres && media.genres.length > 0 ? media.genres.slice(0, 4) : existing.genres,
        synopsis: cleanSynopsis || existing.synopsis,
        lastUpdated: todayIso,
      };
      updated += 1;
      if (sampleTitles.length < 5) {
        sampleTitles.push(existing.title);
      }
    } else {
      const mood = deriveMoodFromGenres(media.genres);
      const base = mapAniListToNewShow(media, mood, nextShows.length + 1, 'poster');
      const realTotal =
        typeof media.episodes === 'number' && media.episodes > 0
          ? media.episodes
          : Math.max(base.totalEpisodes, progressRaw, 1);

      const nextWatched =
        mappedStatus === 'completed'
          ? realTotal
          : Math.min(realTotal, Math.max(0, progressRaw));

      const newEntry: ShowEntry = {
        ...base,
        episodesWatched: nextWatched,
        totalEpisodes: realTotal,
        status: mappedStatus,
        rating: userScore ?? base.rating,
        lastUpdated: todayIso,
        reflection:
          entry.status === 'PAUSED'
            ? `Paused entry imported from AniList. ${base.reflection}`.trim()
            : base.reflection,
      };

      nextShows.push(newEntry);
      added += 1;
      if (sampleTitles.length < 5) {
        sampleTitles.push(newEntry.title);
      }
    }
  }

  return {
    shows: nextShows.map((s, idx) => ({ ...s, index: idx + 1 })),
    added,
    updated,
    skipped,
    sampleTitles,
  };
}

export interface AniListAiringResponse {
  id: number;
  status: string | null;
  episodes: number | null;
  endDate?: {
    year: number | null;
    month: number | null;
    day: number | null;
  } | null;
  nextAiringEpisode: {
    airingAt: number;
    timeUntilAiring: number;
    episode: number;
  } | null;
  trailer?: {
    id: string | null;
    site: string | null;
  } | null;
}

const AIRING_BATCH_QUERY = `
  query ($ids: [Int]) {
    Page(perPage: 50) {
      media(id_in: $ids, type: ANIME) {
        id
        status
        episodes
        endDate {
          year
          month
          day
        }
        nextAiringEpisode {
          airingAt
          timeUntilAiring
          episode
        }
        trailer {
          id
          site
        }
      }
    }
  }
`;

export async function fetchAniListAiringBatch(
  ids: number[],
  signal?: AbortSignal
): Promise<Map<number, AniListAiringResponse>> {
  const uniqueIds = Array.from(new Set(ids.filter((id) => Number.isFinite(id) && id > 0)));
  const results = new Map<number, AniListAiringResponse>();
  if (uniqueIds.length === 0) return results;

  for (let i = 0; i < uniqueIds.length; i += 50) {
    if (signal?.aborted) break;
    const chunk = uniqueIds.slice(i, i + 50);
    const data = await postAniList<{ Page?: { media?: AniListAiringResponse[] } }>(
      AIRING_BATCH_QUERY,
      { ids: chunk },
      signal
    );
    for (const item of data?.Page?.media ?? []) {
      results.set(item.id, item);
    }
  }
  return results;
}
