import type { KisekiSettings, ShowEntry } from '../types';

export const SETTINGS_STORAGE_KEY = 'kiseki_settings_v1';

export const SUPPORTED_REGIONS: { code: string; label: string }[] = [
  { code: 'US', label: 'United States (US)' },
  { code: 'EG', label: 'Egypt (EG)' },
  { code: 'GB', label: 'United Kingdom (GB)' },
  { code: 'CA', label: 'Canada (CA)' },
  { code: 'DE', label: 'Germany (DE)' },
  { code: 'FR', label: 'France (FR)' },
  { code: 'JP', label: 'Japan (JP)' },
  { code: 'KR', label: 'South Korea (KR)' },
  { code: 'AU', label: 'Australia (AU)' },
  { code: 'SA', label: 'Saudi Arabia (SA)' },
  { code: 'AE', label: 'United Arab Emirates (AE)' },
  { code: 'BR', label: 'Brazil (BR)' },
  { code: 'IN', label: 'India (IN)' },
];

export const DEFAULT_SETTINGS: KisekiSettings = {
  defaultWatchAction: 'ask',
  customUrlTemplate: '',
  streamingRegion: 'US',
  anilistClientId: '',
  autoBackupEnabled: false,
  desktopNotificationsEnabled: false,
};

const VALID_DEFAULT_ACTIONS = new Set<KisekiSettings['defaultWatchAction']>([
  'ask',
  'stremio',
  'custom',
  'official',
]);

export function loadSettings(): KisekiSettings {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<KisekiSettings>;
    return {
      defaultWatchAction: VALID_DEFAULT_ACTIONS.has(
        parsed.defaultWatchAction as KisekiSettings['defaultWatchAction']
      )
        ? (parsed.defaultWatchAction as KisekiSettings['defaultWatchAction'])
        : DEFAULT_SETTINGS.defaultWatchAction,
      customUrlTemplate:
        typeof parsed.customUrlTemplate === 'string'
          ? parsed.customUrlTemplate.trim()
          : '',
      streamingRegion:
        typeof parsed.streamingRegion === 'string' &&
        /^[A-Z]{2}$/.test(parsed.streamingRegion.trim().toUpperCase())
          ? parsed.streamingRegion.trim().toUpperCase()
          : 'US',
      anilistClientId:
        typeof parsed.anilistClientId === 'string'
          ? parsed.anilistClientId.trim()
          : '',
      autoBackupEnabled: Boolean(parsed.autoBackupEnabled),
      desktopNotificationsEnabled: Boolean(parsed.desktopNotificationsEnabled),
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: KisekiSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function sanitizeExternalUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function isValidImdbId(raw?: string | null): raw is string {
  return typeof raw === 'string' && /^tt\d{5,12}$/.test(raw.trim());
}

export type StremioShowInput = Pick<ShowEntry, 'title' | 'imdbId' | 'mediaType'> &
  Partial<Pick<ShowEntry, 'episodesWatched' | 'totalEpisodes' | 'status'>> & {
    season?: number;
  };

export function getStremioTargetEpisode(
  show: Partial<Pick<ShowEntry, 'episodesWatched' | 'totalEpisodes' | 'status' | 'mediaType'>> & {
    season?: number;
  }
): { season: number; episode: number } | null {
  if (show.mediaType === 'movie') return null;
  if (show.status === 'completed') return null;
  if (typeof show.episodesWatched !== 'number' || !Number.isFinite(show.episodesWatched)) {
    return null;
  }
  const watched = Math.max(0, Math.floor(show.episodesWatched));
  const total =
    typeof show.totalEpisodes === 'number' && Number.isFinite(show.totalEpisodes)
      ? Math.max(0, Math.floor(show.totalEpisodes))
      : 0;
  if (total > 0 && watched >= total) return null;

  const season =
    typeof show.season === 'number' && Number.isFinite(show.season) && show.season >= 1
      ? Math.floor(show.season)
      : 1;
  return { season, episode: watched + 1 };
}

function buildStremioDetailPath(show: StremioShowInput): string | null {
  if (!isValidImdbId(show.imdbId)) return null;
  const imdbId = show.imdbId.trim();
  const kind = show.mediaType === 'movie' ? 'movie' : 'series';
  if (kind === 'series') {
    const target = getStremioTargetEpisode(show);
    if (target) {
      return `detail/series/${imdbId}/${imdbId}:${target.season}:${target.episode}`;
    }
  }
  return `detail/${kind}/${imdbId}`;
}

export function buildStremioUrl(show: StremioShowInput): string {
  const detailPath = buildStremioDetailPath(show);
  if (detailPath) return `stremio:///${detailPath}`;
  return `stremio:///search?search=${encodeURIComponent(show.title.trim())}`;
}

export function buildStremioWebUrl(show: StremioShowInput): string {
  const detailPath = buildStremioDetailPath(show);
  if (detailPath) return `https://web.stremio.com/#/${detailPath}`;
  return `https://web.stremio.com/#/search?search=${encodeURIComponent(show.title.trim())}`;
}

export function getNextEpisodeNumber(
  show: Pick<ShowEntry, 'episodesWatched' | 'totalEpisodes'>
): number {
  const total = Math.max(1, show.totalEpisodes);
  return Math.min(total, Math.max(1, show.episodesWatched + 1));
}

export function buildCustomWatchUrl(
  template: string,
  show: Pick<ShowEntry, 'title' | 'episodesWatched' | 'totalEpisodes' | 'imdbId'>
): string | null {
  const trimmed = template.trim();
  if (!trimmed) return null;

  const nextEp = getNextEpisodeNumber(show);
  const imdbSafe = isValidImdbId(show.imdbId) ? show.imdbId.trim() : '';

  const expanded = trimmed
    .replaceAll('{title}', encodeURIComponent(show.title.trim()))
    .replaceAll('{episode}', encodeURIComponent(String(nextEp)))
    .replaceAll('{imdb_id}', encodeURIComponent(imdbSafe));

  return sanitizeExternalUrl(expanded);
}

export function isSafeYoutubeKey(key?: string | null): key is string {
  return typeof key === 'string' && /^[a-zA-Z0-9_-]{6,20}$/.test(key.trim());
}

export function buildYoutubeEmbedUrl(key?: string | null): string | null {
  if (!isSafeYoutubeKey(key)) return null;
  return `https://www.youtube-nocookie.com/embed/${key.trim()}?autoplay=1&rel=0`;
}
