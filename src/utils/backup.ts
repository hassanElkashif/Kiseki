import { MOOD_MAP, MOOD_STAMPS } from '../data/seed';
import type {
  AppState,
  CardFormat,
  MediaKind,
  MoodStampId,
  ShowEntry,
  WatchStatus,
} from '../types';
import { deriveStatus } from './archive';

export const BACKUP_FORMAT_VERSION = 1;

export interface KisekiBackupPayload {
  app: 'kiseki';
  version: number;
  exportedAt: string;
  state: AppState;
}

export type BackupParseResult =
  | {
      ok: true;
      state: AppState;
      count: number;
      exportedAt?: string;
    }
  | {
      ok: false;
      error: string;
    };

const VALID_MOODS = new Set<MoodStampId>(MOOD_STAMPS.map((m) => m.id));
const VALID_KINDS = new Set<MediaKind>(['Anime', 'K-Drama', 'C-Drama', 'Visual Note']);
const VALID_FORMATS = new Set<CardFormat>(['poster', 'still', 'cluster']);
const VALID_STATUSES = new Set<WatchStatus>([
  'watching',
  'completed',
  'planned',
  'paused',
  'dropped',
]);

export const AUTO_BACKUP_EDIT_THRESHOLD = 5;
export const AUTO_BACKUP_INTERVAL_MS = 30 * 60 * 1000; // 30 minutes

export function getBackupFilename(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  return `kiseki-backup-${year}-${month}-${day}-${hours}${minutes}.json`;
}

export function shouldTriggerAutoBackup(params: {
  enabled: boolean;
  editsSinceBackup: number;
  lastAutoBackupAtMs: number | null;
  nowMs?: number;
}): boolean {
  if (!params.enabled || params.editsSinceBackup <= 0) return false;
  if (params.lastAutoBackupAtMs !== null) {
    const elapsed = (params.nowMs ?? Date.now()) - params.lastAutoBackupAtMs;
    return elapsed >= AUTO_BACKUP_INTERVAL_MS;
  }
  return params.editsSinceBackup >= AUTO_BACKUP_EDIT_THRESHOLD;
}

export const SYNC_ACTIVITY_STORAGE_KEY = 'kiseki_last_sync_activity_v1';

export type SyncActivityKind = 'saved' | 'exported' | 'synced';

export interface SyncActivity {
  kind: SyncActivityKind;
  atMs: number;
}

export function loadSyncActivity(): SyncActivity | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SYNC_ACTIVITY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SyncActivity>;
    if (
      (parsed.kind !== 'saved' && parsed.kind !== 'exported' && parsed.kind !== 'synced') ||
      typeof parsed.atMs !== 'number' ||
      !Number.isFinite(parsed.atMs)
    ) {
      return null;
    }
    return { kind: parsed.kind, atMs: parsed.atMs };
  } catch {
    return null;
  }
}

export function saveSyncActivity(activity: SyncActivity): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SYNC_ACTIVITY_STORAGE_KEY, JSON.stringify(activity));
  } catch {
    // Ignore storage quota errors
  }
}

export function formatRelativeAge(atMs: number, nowMs = Date.now()): string {
  const diffMs = Math.max(0, nowMs - atMs);
  if (diffMs < 60 * 1000) return 'just now';
  const minutes = Math.floor(diffMs / (60 * 1000));
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export function formatCompactActivityLabel(
  activity: SyncActivity | null,
  nowMs = Date.now()
): string {
  if (!activity) return 'Saved just now';
  const age = formatRelativeAge(activity.atMs, nowMs);
  if (activity.kind === 'synced') return `Synced ${age}`;
  return `Saved ${age}`;
}

export function formatActivityTooltip(
  activity: SyncActivity | null,
  nowMs = Date.now()
): string {
  if (!activity) return 'Export JSON Backup';
  const age = formatRelativeAge(activity.atMs, nowMs);
  const timeStr = new Date(activity.atMs).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
  const prefix =
    activity.kind === 'synced'
      ? 'Last synced with AniList'
      : activity.kind === 'exported'
        ? 'Last JSON backup exported'
        : 'Last saved locally';
  return `${prefix} ${age} (${timeStr})`;
}

export function createBackupPayload(state: AppState, now = new Date()): KisekiBackupPayload {
  return {
    app: 'kiseki',
    version: BACKUP_FORMAT_VERSION,
    exportedAt: now.toISOString(),
    state: {
      shows: state.shows.map((show, idx) => ({ ...show, index: idx + 1 })),
      pinnedQuoteShowId: state.pinnedQuoteShowId,
      favoriteHeroId: state.favoriteHeroId,
      streakDays: Math.max(0, Math.floor(state.streakDays || 0)),
      lastLogDate: state.lastLogDate || now.toISOString().slice(0, 10),
    },
  };
}

function asNonEmptyString(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : fallback;
}

function asFiniteNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function asOptionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

function asOptionalPositiveInt(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  const rounded = Math.floor(value);
  return rounded > 0 ? rounded : undefined;
}

function sanitizeShowEntry(raw: unknown, fallbackIndex: number): ShowEntry | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;

  const title = asNonEmptyString(obj.title);
  if (!title) return null;

  const rawMood = asNonEmptyString(obj.mood);
  const mood: MoodStampId = VALID_MOODS.has(rawMood as MoodStampId)
    ? (rawMood as MoodStampId)
    : 'melancholic-rain';

  const rawKind = asNonEmptyString(obj.kind);
  const kind: MediaKind = VALID_KINDS.has(rawKind as MediaKind)
    ? (rawKind as MediaKind)
    : 'Anime';

  const rawFormat = asNonEmptyString(obj.format);
  const format: CardFormat = VALID_FORMATS.has(rawFormat as CardFormat)
    ? (rawFormat as CardFormat)
    : 'poster';

  const totalEpisodes = Math.max(1, Math.floor(asFiniteNumber(obj.totalEpisodes, 12)));
  const episodesWatched = Math.min(
    totalEpisodes,
    Math.max(0, Math.floor(asFiniteNumber(obj.episodesWatched, 0)))
  );

  const rawStatus = asNonEmptyString(obj.status);
  const status: WatchStatus = VALID_STATUSES.has(rawStatus as WatchStatus)
    ? (rawStatus as WatchStatus)
    : deriveStatus(episodesWatched, totalEpisodes);

  const year = Math.floor(asFiniteNumber(obj.year, new Date().getFullYear()));
  const minutesPerEpisode = Math.max(
    1,
    Math.floor(asFiniteNumber(obj.minutesPerEpisode, kind === 'K-Drama' || kind === 'C-Drama' ? 60 : 24))
  );
  const rating = Number(Math.min(10, Math.max(0, asFiniteNumber(obj.rating, 8.5))).toFixed(1));

  const id =
    asNonEmptyString(obj.id) ||
    `backup-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${fallbackIndex}`;

  const traits = Array.isArray(obj.traits)
    ? obj.traits.filter((t): t is string => typeof t === 'string' && t.trim().length > 0).slice(0, 6)
    : [MOOD_MAP[mood].shortLabel, kind];

  const streaming = Array.isArray(obj.streaming)
    ? obj.streaming.filter((s): s is string => typeof s === 'string' && s.trim().length > 0).slice(0, 6)
    : ['Archive'];

  const genres = Array.isArray(obj.genres)
    ? obj.genres.filter((g): g is string => typeof g === 'string' && g.trim().length > 0).slice(0, 6)
    : undefined;

  const cast = Array.isArray(obj.cast)
    ? obj.cast
        .filter((c): c is Record<string, unknown> => Boolean(c) && typeof c === 'object')
        .map((c) => {
          const name = asNonEmptyString(c.name, 'Cast');
          return {
            name,
            role: asNonEmptyString(c.role, 'Role'),
            initials: asNonEmptyString(c.initials, name.slice(0, 2).toUpperCase()),
          };
        })
        .slice(0, 8)
    : [{ name: title, role: 'Lead', initials: title.slice(0, 2).toUpperCase() }];

  const entry: ShowEntry = {
    id,
    index: fallbackIndex,
    title,
    originalTitle: asNonEmptyString(obj.originalTitle, title),
    year: year >= 1900 && year <= 2100 ? year : new Date().getFullYear(),
    kind,
    studio: asNonEmptyString(obj.studio, 'Archive'),
    director: asOptionalString(obj.director),
    episodesWatched,
    totalEpisodes,
    minutesPerEpisode,
    status,
    mood,
    format,
    imageUrl: asOptionalString(obj.imageUrl),
    fallbackImageUrl: asOptionalString(obj.fallbackImageUrl),
    bannerUrl: asOptionalString(obj.bannerUrl),
    accentColor:
      typeof obj.accentColor === 'string' && /^#[0-9A-Fa-f]{6}$/.test(obj.accentColor.trim())
        ? obj.accentColor.trim()
        : undefined,
    synopsis: asOptionalString(obj.synopsis),
    genres,
    anilistId: asOptionalPositiveInt(obj.anilistId),
    tmdbId: asOptionalPositiveInt(obj.tmdbId),
    imdbId:
      typeof obj.imdbId === 'string' && /^tt\d+$/.test(obj.imdbId.trim())
        ? obj.imdbId.trim()
        : undefined,
    mediaType:
      obj.mediaType === 'movie' || obj.mediaType === 'tv' ? obj.mediaType : undefined,
    trailer:
      obj.trailer &&
      typeof obj.trailer === 'object' &&
      typeof (obj.trailer as Record<string, unknown>).key === 'string' &&
      typeof (obj.trailer as Record<string, unknown>).site === 'string'
        ? {
            site: String((obj.trailer as Record<string, unknown>).site),
            key: String((obj.trailer as Record<string, unknown>).key),
            name: asOptionalString((obj.trailer as Record<string, unknown>).name),
          }
        : undefined,
    watchProviders:
      obj.watchProviders &&
      typeof obj.watchProviders === 'object' &&
      !Array.isArray(obj.watchProviders) &&
      typeof (obj.watchProviders as Record<string, unknown>).region === 'string' &&
      Array.isArray((obj.watchProviders as Record<string, unknown>).providers) &&
      typeof (obj.watchProviders as Record<string, unknown>).fetchedAt === 'number'
        ? {
            region: String((obj.watchProviders as Record<string, unknown>).region),
            link: asOptionalString((obj.watchProviders as Record<string, unknown>).link),
            providers: ((obj.watchProviders as Record<string, unknown>).providers as unknown[])
              .filter(
                (p): p is Record<string, unknown> =>
                  Boolean(p) &&
                  typeof p === 'object' &&
                  typeof (p as Record<string, unknown>).name === 'string'
              )
              .map((p) => {
                const kind = String(p.kind);
                return {
                  name: String(p.name),
                  logoPath: asOptionalString(p.logoPath),
                  kind: (kind === 'flatrate' || kind === 'free' || kind === 'rent' || kind === 'buy'
                    ? kind
                    : 'flatrate') as 'flatrate' | 'free' | 'rent' | 'buy',
                };
              })
              .slice(0, 8),
            fetchedAt: Number((obj.watchProviders as Record<string, unknown>).fetchedAt),
          }
        : undefined,
    airingStatus: asOptionalString(obj.airingStatus),
    artKey: asOptionalString(obj.artKey) as ShowEntry['artKey'],
    quote: typeof obj.quote === 'string' ? obj.quote : '',
    reflection: typeof obj.reflection === 'string' ? obj.reflection : '',
    traits,
    streaming,
    cast,
    rating,
    lastUpdated: asNonEmptyString(obj.lastUpdated, new Date().toISOString().slice(0, 10)),
    isPinnedByUser: Boolean(obj.isPinnedByUser),
    isFavoriteHero: Boolean(obj.isFavoriteHero),
  };

  return entry;
}

export function parseAndValidateBackupJson(rawJson: string): BackupParseResult {
  if (!rawJson || !rawJson.trim()) {
    return { ok: false, error: 'The selected file is empty.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return {
      ok: false,
      error: 'Invalid JSON syntax. Please choose an uncorrupted Kiseki backup file.',
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Backup file format is invalid. Expected a JSON object.' };
  }

  const root = parsed as Record<string, unknown>;
  const exportedAt = asOptionalString(root.exportedAt);

  // Support both wrapped KisekiBackupPayload ({ app: 'kiseki', version, state }) and raw AppState ({ shows })
  let candidateState: Record<string, unknown> | null = null;
  if (root.state && typeof root.state === 'object' && !Array.isArray(root.state)) {
    candidateState = root.state as Record<string, unknown>;
  } else if (Array.isArray(root.shows)) {
    candidateState = root;
  }

  if (!candidateState || !Array.isArray(candidateState.shows)) {
    return {
      ok: false,
      error: 'Missing a valid "shows" list. Make sure this is a Kiseki backup JSON file.',
    };
  }

  if (candidateState.shows.length === 0) {
    return { ok: false, error: 'This backup contains 0 titles and cannot be imported.' };
  }

  const sanitizedShows: ShowEntry[] = [];
  for (let i = 0; i < candidateState.shows.length; i += 1) {
    const entry = sanitizeShowEntry(candidateState.shows[i], sanitizedShows.length + 1);
    if (entry) {
      sanitizedShows.push(entry);
    }
  }

  if (sanitizedShows.length === 0) {
    return {
      ok: false,
      error: 'No valid titles found in this backup file.',
    };
  }

  const validIds = new Set(sanitizedShows.map((s) => s.id));
  const rawHeroId = asNonEmptyString(candidateState.favoriteHeroId);
  const rawQuoteId = asNonEmptyString(candidateState.pinnedQuoteShowId);
  const streakDays = Math.max(0, Math.floor(asFiniteNumber(candidateState.streakDays, 0)));
  const lastLogDate = asNonEmptyString(
    candidateState.lastLogDate,
    new Date().toISOString().slice(0, 10)
  );

  return {
    ok: true,
    state: {
      shows: sanitizedShows,
      favoriteHeroId: validIds.has(rawHeroId) ? rawHeroId : sanitizedShows[0].id,
      pinnedQuoteShowId: validIds.has(rawQuoteId) ? rawQuoteId : sanitizedShows[0].id,
      streakDays,
      lastLogDate,
    },
    count: sanitizedShows.length,
    exportedAt,
  };
}

function findMatchingIndex(existing: ShowEntry[], incoming: ShowEntry): number {
  return existing.findIndex((s) => {
    if (incoming.anilistId && s.anilistId && s.anilistId === incoming.anilistId) return true;
    if (incoming.tmdbId && s.tmdbId && s.tmdbId === incoming.tmdbId) return true;
    if (s.id === incoming.id) return true;
    return s.title.trim().toLowerCase() === incoming.title.trim().toLowerCase() && s.kind === incoming.kind;
  });
}

export function mergeBackupState(
  current: AppState,
  incoming: AppState
): { state: AppState; added: number; updated: number } {
  const nextShows = [...current.shows];
  let added = 0;
  let updated = 0;

  for (const item of incoming.shows) {
    const matchIdx = findMatchingIndex(nextShows, item);
    if (matchIdx === -1) {
      // Ensure unique ID if another entry happens to collide
      const hasIdCollision = nextShows.some((s) => s.id === item.id);
      const uniqueItem = hasIdCollision
        ? { ...item, id: `${item.id}-${Date.now()}-${added}` }
        : item;
      nextShows.push(uniqueItem);
      added += 1;
    } else {
      const existing = nextShows[matchIdx];
      const mergedTotal = Math.max(existing.totalEpisodes, item.totalEpisodes);
      const incomingIsNewer = item.lastUpdated >= existing.lastUpdated;
      const mergedWatched = incomingIsNewer
        ? Math.min(mergedTotal, Math.max(existing.episodesWatched, item.episodesWatched))
        : existing.episodesWatched;

      nextShows[matchIdx] = {
        ...existing,
        ...item,
        id: existing.id,
        totalEpisodes: mergedTotal,
        episodesWatched: mergedWatched,
        status: incomingIsNewer ? item.status : existing.status,
        quote: item.quote || existing.quote,
        reflection: item.reflection || existing.reflection,
        imageUrl: item.imageUrl || existing.imageUrl,
        fallbackImageUrl: existing.fallbackImageUrl || item.fallbackImageUrl,
        bannerUrl: item.bannerUrl || existing.bannerUrl,
        accentColor: item.accentColor || existing.accentColor,
      };
      updated += 1;
    }
  }

  const reindexed = nextShows.map((s, idx) => ({ ...s, index: idx + 1 }));
  const validIds = new Set(reindexed.map((s) => s.id));

  return {
    state: {
      shows: reindexed,
      favoriteHeroId: validIds.has(current.favoriteHeroId)
        ? current.favoriteHeroId
        : validIds.has(incoming.favoriteHeroId)
        ? incoming.favoriteHeroId
        : reindexed[0]?.id || '',
      pinnedQuoteShowId: validIds.has(current.pinnedQuoteShowId)
        ? current.pinnedQuoteShowId
        : validIds.has(incoming.pinnedQuoteShowId)
        ? incoming.pinnedQuoteShowId
        : reindexed[0]?.id || '',
      streakDays: Math.max(current.streakDays, incoming.streakDays),
      lastLogDate:
        current.lastLogDate >= incoming.lastLogDate ? current.lastLogDate : incoming.lastLogDate,
    },
    added,
    updated,
  };
}

export function replaceBackupState(incoming: AppState): AppState {
  const reindexed = incoming.shows.map((s, idx) => ({ ...s, index: idx + 1 }));
  const validIds = new Set(reindexed.map((s) => s.id));
  return {
    shows: reindexed,
    favoriteHeroId: validIds.has(incoming.favoriteHeroId)
      ? incoming.favoriteHeroId
      : reindexed[0]?.id || '',
    pinnedQuoteShowId: validIds.has(incoming.pinnedQuoteShowId)
      ? incoming.pinnedQuoteShowId
      : reindexed[0]?.id || '',
    streakDays: Math.max(0, incoming.streakDays),
    lastLogDate: incoming.lastLogDate || new Date().toISOString().slice(0, 10),
  };
}

export function downloadBackupFile(state: AppState, now = new Date()): string {
  const payload = createBackupPayload(state, now);
  const filename = getBackupFilename(now);
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);

  return filename;
}
