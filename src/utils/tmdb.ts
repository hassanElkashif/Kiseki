import { MOOD_MAP } from '../data/seed';
import type {
  CardFormat,
  MediaKind,
  MoodStampId,
  ShowEntry,
  ShowTrailer,
  ShowWatchProviders,
  TmdbTvDetails,
  TmdbTvResult,
  WatchProviderBadge,
} from '../types';
import { deriveStatus } from './archive';

export const TMDB_API_BASE = 'https://api.themoviedb.org/3';
export const TMDB_POSTER_BASE = 'https://image.tmdb.org/t/p/w780';
export const TMDB_BACKDROP_BASE = 'https://image.tmdb.org/t/p/w1280';

export const TMDB_CACHE_KEY = 'kiseki_tmdb_cache_v3';
const STALE_TMDB_CACHE_KEYS = ['kiseki_tmdb_cache_v1', 'kiseki_tmdb_cache_v2'];
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 7000;

export interface TmdbImageItem {
  file_path: string;
  iso_639_1: string | null;
  vote_average: number;
  vote_count: number;
  width?: number;
  height?: number;
}

export interface TmdbImagesResponse {
  backdrops?: TmdbImageItem[];
  posters?: TmdbImageItem[];
}

interface TmdbCacheRecord {
  timestamp: number;
  data: TmdbTvDetails;
}

type TmdbCacheMap = Record<string, TmdbCacheRecord>;

export interface TmdbRequestConfig {
  url: string;
  headers: Record<string, string>;
  authMode: 'bearer' | 'api_key';
}

export interface TmdbSearchResult {
  items: TmdbTvResult[];
  failed: boolean;
  missingKey?: boolean;
  errorMessage?: string;
}

export function getTmdbApiKey(): string {
  if (typeof import.meta !== 'undefined' && import.meta.env?.VITE_TMDB_API_KEY) {
    return String(import.meta.env.VITE_TMDB_API_KEY).trim();
  }
  return '';
}

export function isBearerToken(apiKey: string): boolean {
  return apiKey.trim().startsWith('eyJ');
}

export function buildTmdbRequest(
  path: string,
  params: Record<string, string | number | undefined>,
  apiKey: string
): TmdbRequestConfig {
  const cleanKey = apiKey.trim();
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = new URL(`${TMDB_API_BASE}${normalizedPath}`);

  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') {
      url.searchParams.set(k, String(v));
    }
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (isBearerToken(cleanKey)) {
    headers.Authorization = `Bearer ${cleanKey}`;
    return { url: url.toString(), headers, authMode: 'bearer' };
  }

  url.searchParams.set('api_key', cleanKey);
  return { url: url.toString(), headers, authMode: 'api_key' };
}

export function buildTmdbImageUrl(
  path: string | null | undefined,
  variant: 'poster' | 'backdrop'
): string | undefined {
  if (!path) return undefined;
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const base = variant === 'backdrop' ? TMDB_BACKDROP_BASE : TMDB_POSTER_BASE;
  return `${base}${cleanPath}`;
}

export function parseTmdbYear(firstAirDate?: string | null): number | undefined {
  if (!firstAirDate || firstAirDate.length < 4) return undefined;
  const year = Number.parseInt(firstAirDate.slice(0, 4), 10);
  return Number.isFinite(year) && year > 1900 ? year : undefined;
}

export function detectDramaKind(item: Pick<TmdbTvResult, 'original_language' | 'origin_country'>): MediaKind {
  const lang = (item.original_language || '').toLowerCase();
  const countries = (item.origin_country || []).map((c) => c.toUpperCase());
  if (lang === 'ko' || countries.includes('KR')) return 'K-Drama';
  if (lang === 'zh' || countries.includes('CN') || countries.includes('TW') || countries.includes('HK')) {
    return 'C-Drama';
  }
  if (lang === 'ja' || countries.includes('JP')) return 'Anime';
  return 'K-Drama';
}

export function pickBestTmdbMatch(
  results: TmdbTvResult[],
  target: Pick<ShowEntry, 'title' | 'originalTitle' | 'year' | 'kind'>
): TmdbTvResult | null {
  if (results.length === 0) return null;

  const titleLower = target.title.trim().toLowerCase();
  const origLower = target.originalTitle.trim().toLowerCase();
  const expectedLang =
    target.kind === 'K-Drama' ? 'ko' : target.kind === 'C-Drama' ? 'zh' : '';

  let best = results[0];
  let bestScore = -1;

  for (const candidate of results) {
    let score = 0;
    const candName = (candidate.name || '').trim().toLowerCase();
    const candOrig = (candidate.original_name || '').trim().toLowerCase();
    const candYear = parseTmdbYear(candidate.first_air_date);

    if (origLower && candOrig === origLower) score += 80;
    if (candName === titleLower) score += 50;
    if (candName.includes(titleLower) || titleLower.includes(candName)) score += 15;
    if (expectedLang && (candidate.original_language || '').toLowerCase() === expectedLang) {
      score += 40;
    }
    if (candYear && candYear === target.year) score += 35;
    if (candidate.poster_path) score += 8;
    if (candidate.backdrop_path) score += 5;

    if (score > bestScore) {
      bestScore = score;
      best = candidate;
    }
  }

  return best;
}

export function mapTmdbToShowUpdate(show: ShowEntry, details: TmdbTvDetails): ShowEntry {
  const realEpisodes =
    typeof details.number_of_episodes === 'number' && details.number_of_episodes > 0
      ? details.number_of_episodes
      : show.totalEpisodes;

  const clampedWatched = Math.min(show.episodesWatched, realEpisodes);
  const posterUrl = buildTmdbImageUrl(details.poster_path, 'poster') || show.imageUrl;
  const bannerUrl =
    buildTmdbImageUrl(details.backdrop_path, 'backdrop') ||
    buildTmdbImageUrl(details.poster_path, 'poster') ||
    show.bannerUrl;
  const year = parseTmdbYear(details.first_air_date) || show.year;
  const tmdbScore =
    typeof details.vote_average === 'number' && details.vote_average > 0
      ? Number(details.vote_average.toFixed(1))
      : undefined;
  const hasUserRating =
    typeof show.rating === 'number' && Number.isFinite(show.rating) && show.rating > 0;
  const rating = hasUserRating ? show.rating : (tmdbScore ?? show.rating);

  const derivedStatus = deriveStatus(clampedWatched, realEpisodes);
  let nextStatus = show.status || derivedStatus;
  if (show.status !== 'paused' && show.status !== 'dropped') {
    const completedChanged =
      (realEpisodes > 0 && clampedWatched >= realEpisodes && show.status !== 'completed') ||
      (show.status === 'completed' && clampedWatched < realEpisodes);
    if (!show.status || completedChanged) {
      nextStatus = derivedStatus;
    }
  }

  const overview = details.overview?.trim();
  const networkName = details.networks?.[0]?.name || show.studio;
  const genres =
    details.genres && details.genres.length > 0
      ? details.genres.map((g) => g.name).slice(0, 4)
      : show.genres;

  return {
    ...show,
    tmdbId: details.id,
    originalTitle: details.original_name || show.originalTitle,
    imageUrl: posterUrl,
    fallbackImageUrl: show.fallbackImageUrl || show.imageUrl,
    bannerUrl,
    totalEpisodes: realEpisodes,
    episodesWatched: clampedWatched,
    status: nextStatus,
    year,
    rating,
    studio: networkName,
    genres,
    synopsis: overview || show.synopsis,
  };
}

export function mapTmdbToNewShow(
  details: TmdbTvDetails,
  mood: MoodStampId,
  index: number,
  format: CardFormat = 'poster'
): ShowEntry {
  const title = details.name || details.original_name || 'Untitled Series';
  const kind = detectDramaKind(details);
  const totalEpisodes =
    typeof details.number_of_episodes === 'number' && details.number_of_episodes > 0
      ? details.number_of_episodes
      : 16;
  const posterUrl = buildTmdbImageUrl(details.poster_path, 'poster');
  const bannerUrl = buildTmdbImageUrl(details.backdrop_path, 'backdrop') || posterUrl;
  const year = parseTmdbYear(details.first_air_date) || new Date().getFullYear();
  const overview = details.overview?.trim() || '';
  const firstSentence = overview.split(/(?<=[.!?])\s+/)[0] || '';
  const networkName = details.networks?.[0]?.name || 'Television Series';
  const genres = details.genres?.map((g) => g.name).slice(0, 4) || [];
  const rating =
    typeof details.vote_average === 'number' && details.vote_average > 0
      ? Number(details.vote_average.toFixed(1))
      : 8.2;
  const runtime =
    details.episode_run_time && details.episode_run_time[0] > 0
      ? details.episode_run_time[0]
      : kind === 'K-Drama' || kind === 'C-Drama'
        ? 60
        : 24;

  return {
    id: `tmdb-${details.id}`,
    index,
    tmdbId: details.id,
    title,
    originalTitle: details.original_name || title,
    year,
    kind,
    studio: networkName,
    episodesWatched: 0,
    totalEpisodes,
    minutesPerEpisode: runtime,
    status: 'planned',
    mood,
    format,
    imageUrl: posterUrl,
    bannerUrl,
    synopsis: overview || undefined,
    genres,
    artKey: 'custom',
    quote:
      firstSentence.length > 10 && firstSentence.length <= 130
        ? firstSentence
        : `${details.original_name || title} — added from TMDB.`,
    reflection: overview ? overview.slice(0, 260) : 'Pinned directly from TMDB.',
    traits: genres.length > 0 ? genres.slice(0, 3) : [MOOD_MAP[mood].shortLabel, kind],
    streaming: ['TMDB Entry'],
    cast: [{ name: networkName, role: 'Network', initials: networkName.slice(0, 2).toUpperCase() }],
    rating,
    lastUpdated: new Date().toISOString().slice(0, 10),
    isPinnedByUser: true,
  };
}

function readCache(): TmdbCacheMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(TMDB_CACHE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as TmdbCacheMap;
  } catch {
    return {};
  }
}

function writeCache(cache: TmdbCacheMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(TMDB_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore storage quota errors
  }
}

function clearStaleTmdbCaches(): void {
  if (typeof window === 'undefined') return;
  try {
    for (const staleKey of STALE_TMDB_CACHE_KEYS) {
      window.localStorage.removeItem(staleKey);
    }
  } catch {
    // Ignore storage access errors
  }
}

function getCachedTmdbDetails(cacheKey: string): TmdbTvDetails | null {
  const key = cacheKey.trim().toLowerCase();
  const cache = readCache();
  const hit = cache[key];
  if (!hit) return null;
  if (Date.now() - hit.timestamp > CACHE_TTL_MS) return null;
  return hit.data;
}

function setCachedTmdbDetails(cacheKey: string, data: TmdbTvDetails): void {
  const key = cacheKey.trim().toLowerCase();
  const cache = readCache();
  cache[key] = { timestamp: Date.now(), data };
  writeCache(cache);
}

interface TmdbFetchOutcome<T> {
  data: T | null;
  status?: number;
  errorMessage?: string;
}

async function fetchTmdbJson<T>(
  path: string,
  params: Record<string, string | number | undefined>,
  externalSignal?: AbortSignal
): Promise<TmdbFetchOutcome<T>> {
  const apiKey = getTmdbApiKey();
  if (!apiKey) {
    const msg = 'VITE_TMDB_API_KEY is not configured.';
    console.error(`[TMDB] ${path} skipped — ${msg}`);
    return { data: null, errorMessage: msg };
  }

  const req = buildTmdbRequest(path, params, apiKey);
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  const forwardAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      globalThis.clearTimeout(timer);
      return { data: null };
    }
    externalSignal.addEventListener('abort', forwardAbort, { once: true });
  }

  try {
    const res = await fetch(req.url, {
      method: 'GET',
      headers: req.headers,
      signal: controller.signal,
    });

    if (!res.ok) {
      let detail = res.statusText || 'Request failed';
      try {
        const body = (await res.json()) as { status_message?: string };
        if (body?.status_message) detail = body.status_message;
      } catch {
        // Ignore non-JSON error body
      }
      console.error(`[TMDB] ${path} failed — HTTP ${res.status}: ${detail}`);
      return { data: null, status: res.status, errorMessage: `HTTP ${res.status}: ${detail}` };
    }

    const json = (await res.json()) as T;
    return { data: json, status: res.status };
  } catch (err) {
    if (externalSignal?.aborted) {
      return { data: null };
    }
    const detail = err instanceof Error ? err.message : String(err);
    console.error(`[TMDB] ${path} failed — Network error: ${detail}`);
    return { data: null, errorMessage: detail };
  } finally {
    globalThis.clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', forwardAbort);
    }
  }
}

export async function searchTmdbTvWithStatus(
  query: string,
  signal?: AbortSignal
): Promise<TmdbSearchResult> {
  const cleanQuery = query.trim();
  if (cleanQuery.length < 2) return { items: [], failed: false };

  if (!getTmdbApiKey()) {
    console.error('[TMDB] /search/tv skipped — VITE_TMDB_API_KEY is not configured.');
    return {
      items: [],
      failed: true,
      missingKey: true,
      errorMessage: 'VITE_TMDB_API_KEY is not configured.',
    };
  }

  const outcome = await fetchTmdbJson<{ results?: TmdbTvResult[] }>(
    '/search/tv',
    { query: cleanQuery, include_adult: 'false', language: 'en-US' },
    signal
  );

  if (!outcome.data) {
    return {
      items: [],
      failed: !signal?.aborted,
      errorMessage: outcome.errorMessage,
    };
  }

  return { items: (outcome.data.results ?? []).slice(0, 8), failed: false };
}

export function pickBestTextlessImage(
  images?: TmdbImageItem[] | null
): string | null {
  if (!images || images.length === 0) return null;
  const textless = images.filter((img) => img.iso_639_1 === null && Boolean(img.file_path));
  const pool = textless.length > 0 ? textless : images.filter((img) => Boolean(img.file_path));
  if (pool.length === 0) return null;

  const sorted = [...pool].sort((a, b) => {
    const scoreDiff = (b.vote_average || 0) - (a.vote_average || 0);
    if (Math.abs(scoreDiff) > 0.01) return scoreDiff;
    const voteDiff = (b.vote_count || 0) - (a.vote_count || 0);
    if (voteDiff !== 0) return voteDiff;
    return (b.width || 0) - (a.width || 0);
  });

  return sorted[0].file_path || null;
}

export async function fetchTmdbTextlessImages(
  id: number,
  signal?: AbortSignal
): Promise<{ posterPath: string | null; backdropPath: string | null }> {
  const outcome = await fetchTmdbJson<TmdbImagesResponse>(
    `/tv/${id}/images`,
    { include_image_language: 'null' },
    signal
  );

  return {
    posterPath: pickBestTextlessImage(outcome.data?.posters),
    backdropPath: pickBestTextlessImage(outcome.data?.backdrops),
  };
}

export async function fetchTmdbTvDetails(
  id: number,
  signal?: AbortSignal
): Promise<TmdbTvDetails | null> {
  const [detailsOutcome, textless] = await Promise.all([
    fetchTmdbJson<TmdbTvDetails>(`/tv/${id}`, { language: 'en-US' }, signal),
    fetchTmdbTextlessImages(id, signal),
  ]);

  if (!detailsOutcome.data) return null;

  return {
    ...detailsOutcome.data,
    poster_path: textless.posterPath || detailsOutcome.data.poster_path,
    backdrop_path: textless.backdropPath || detailsOutcome.data.backdrop_path,
  };
}

export function shouldHydrateDrama(show: ShowEntry, force = false): boolean {
  if (show.kind !== 'K-Drama' && show.kind !== 'C-Drama') return false;
  if (force) return true;
  const hasValidArtwork = Boolean(show.imageUrl && show.imageUrl.trim().length > 0);
  if (show.tmdbId && hasValidArtwork) return false;
  return true;
}

export async function hydrateSeedDramasFromTMDB(
  shows: ShowEntry[],
  onHydrated: (showId: string, details: TmdbTvDetails) => void,
  signal?: AbortSignal,
  options?: { force?: boolean }
): Promise<void> {
  clearStaleTmdbCaches();
  const force = Boolean(options?.force);
  const dramaTargets = shows.filter((s) => shouldHydrateDrama(s, force));
  if (dramaTargets.length === 0) return;

  const apiKey = getTmdbApiKey();
  if (!apiKey) {
    console.error('[TMDB] Drama hydration skipped — VITE_TMDB_API_KEY is not configured.');
    return;
  }

  const uncached: ShowEntry[] = [];
  for (const show of dramaTargets) {
    const cached = getCachedTmdbDetails(show.title);
    if (cached && !force) {
      onHydrated(show.id, cached);
    } else {
      uncached.push(show);
    }
  }

  const concurrency = 2;
  for (let i = 0; i < uncached.length; i += concurrency) {
    if (signal?.aborted) return;
    const chunk = uncached.slice(i, i + concurrency);
    await Promise.all(
      chunk.map(async (show) => {
        const searchOutcome = await fetchTmdbJson<{ results?: TmdbTvResult[] }>(
          '/search/tv',
          { query: show.title, include_adult: 'false', language: 'en-US' },
          signal
        );
        const best = pickBestTmdbMatch(searchOutcome.data?.results ?? [], show);
        if (!best || signal?.aborted) return;

        const details = await fetchTmdbTvDetails(best.id, signal);
        const merged: TmdbTvDetails = details || best;
        if (!signal?.aborted) {
          setCachedTmdbDetails(show.title, merged);
          onHydrated(show.id, merged);
        }
      })
    );
  }
}

export interface TmdbAiringInfo {
  id: number;
  status?: string;
  nextEpisode?: {
    air_date: string;
    episode_number: number;
    name?: string;
  } | null;
  lastEpisode?: {
    air_date?: string;
    episode_number?: number;
    name?: string;
  } | null;
}

export async function fetchTmdbAiringInfo(
  tmdbId: number,
  signal?: AbortSignal
): Promise<TmdbAiringInfo | null> {
  const outcome = await fetchTmdbJson<{
    id: number;
    status?: string;
    next_episode_to_air?: {
      air_date: string;
      episode_number: number;
      name?: string;
    } | null;
    last_episode_to_air?: {
      air_date?: string;
      episode_number?: number;
      name?: string;
    } | null;
  }>(`/tv/${tmdbId}`, { language: 'en-US' }, signal);

  if (!outcome.data) return null;
  return {
    id: outcome.data.id,
    status: outcome.data.status,
    nextEpisode: outcome.data.next_episode_to_air || null,
    lastEpisode: outcome.data.last_episode_to_air || null,
  };
}

export async function fetchTmdbExternalIds(
  tmdbId: number,
  mediaType: 'tv' | 'movie' = 'tv',
  signal?: AbortSignal
): Promise<{ imdbId?: string } | null> {
  const outcome = await fetchTmdbJson<{ imdb_id?: string | null }>(
    `/${mediaType}/${tmdbId}/external_ids`,
    {},
    signal
  );
  if (!outcome.data) return null;
  const imdb = outcome.data.imdb_id?.trim();
  return {
    imdbId: imdb && /^tt\d{5,12}$/.test(imdb) ? imdb : undefined,
  };
}

interface TmdbWatchProviderRaw {
  provider_name?: string;
  logo_path?: string | null;
}

interface TmdbWatchProvidersResponse {
  results?: Record<
    string,
    {
      link?: string;
      flatrate?: TmdbWatchProviderRaw[];
      free?: TmdbWatchProviderRaw[];
      rent?: TmdbWatchProviderRaw[];
      buy?: TmdbWatchProviderRaw[];
    }
  >;
}

export async function fetchTmdbWatchProviders(
  tmdbId: number,
  region = 'US',
  mediaType: 'tv' | 'movie' = 'tv',
  signal?: AbortSignal
): Promise<ShowWatchProviders | null> {
  const outcome = await fetchTmdbJson<TmdbWatchProvidersResponse>(
    `/${mediaType}/${tmdbId}/watch/providers`,
    {},
    signal
  );
  const results = outcome.data?.results;
  if (!results) return null;

  const upperRegion = region.toUpperCase();
  const regionData = results[upperRegion] || results.US || null;
  const effectiveRegion = results[upperRegion] ? upperRegion : results.US ? 'US' : upperRegion;

  if (!regionData) {
    return { region: upperRegion, providers: [], fetchedAt: Date.now() };
  }

  const seen = new Set<string>();
  const providers: WatchProviderBadge[] = [];

  const pushList = (
    list: TmdbWatchProviderRaw[] | undefined,
    kind: WatchProviderBadge['kind']
  ) => {
    for (const item of list ?? []) {
      const name = item.provider_name?.trim();
      if (!name || seen.has(name.toLowerCase())) continue;
      seen.add(name.toLowerCase());
      providers.push({
        name,
        logoPath: item.logo_path || undefined,
        kind,
      });
    }
  };

  pushList(regionData.flatrate, 'flatrate');
  pushList(regionData.free, 'free');
  if (providers.length < 4) {
    pushList(regionData.rent, 'rent');
    pushList(regionData.buy, 'buy');
  }

  return {
    region: effectiveRegion,
    link: regionData.link,
    providers: providers.slice(0, 6),
    fetchedAt: Date.now(),
  };
}

interface TmdbVideoItem {
  key?: string;
  site?: string;
  type?: string;
  official?: boolean;
  name?: string;
}

export function pickBestTmdbVideo(videos?: TmdbVideoItem[] | null): ShowTrailer | null {
  if (!videos || videos.length === 0) return null;
  const youtube = videos.filter(
    (v) => v.site?.toLowerCase() === 'youtube' && Boolean(v.key)
  );
  if (youtube.length === 0) return null;

  const scoreVideo = (v: TmdbVideoItem): number => {
    let score = 0;
    const type = (v.type || '').toLowerCase();
    if (type === 'trailer') score += 50;
    else if (type === 'teaser') score += 30;
    else if (type === 'clip') score += 15;
    if (v.official) score += 20;
    return score;
  };

  const sorted = [...youtube].sort((a, b) => scoreVideo(b) - scoreVideo(a));
  const best = sorted[0];
  if (!best.key) return null;
  return {
    site: 'youtube',
    key: best.key,
    name: best.name,
  };
}

export async function fetchTmdbTrailer(
  tmdbId: number,
  mediaType: 'tv' | 'movie' = 'tv',
  signal?: AbortSignal
): Promise<ShowTrailer | null> {
  const outcome = await fetchTmdbJson<{ results?: TmdbVideoItem[] }>(
    `/${mediaType}/${tmdbId}/videos`,
    { language: 'en-US' },
    signal
  );
  return pickBestTmdbVideo(outcome.data?.results);
}

export async function lookupTmdbMatchForShow(
  show: Pick<ShowEntry, 'title' | 'originalTitle' | 'year' | 'kind'>,
  signal?: AbortSignal
): Promise<{ tmdbId: number; imdbId?: string } | null> {
  if (!getTmdbApiKey()) return null;
  const outcome = await fetchTmdbJson<{ results?: TmdbTvResult[] }>(
    '/search/tv',
    { query: show.title, include_adult: 'false', language: 'en-US' },
    signal
  );
  const best = pickBestTmdbMatch(outcome.data?.results ?? [], show);
  if (!best) return null;
  const ext = await fetchTmdbExternalIds(best.id, 'tv', signal);
  return {
    tmdbId: best.id,
    imdbId: ext?.imdbId,
  };
}
