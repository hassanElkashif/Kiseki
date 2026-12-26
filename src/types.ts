export type MoodStampId =
  | 'melancholic-rain'
  | 'slow-burn-yearning'
  | 'neon-adrenaline'
  | 'cozy-solitude'
  | 'mind-bender';

export type MediaKind = 'Anime' | 'K-Drama' | 'C-Drama' | 'Visual Note';

export type CardFormat = 'poster' | 'still' | 'cluster';

export type WatchStatus = 'watching' | 'completed' | 'planned' | 'paused' | 'dropped';

export type ViewMode = 'board' | 'watching' | 'radar' | 'soul';

export type PosterArtKey =
  | 'chainsaw'
  | 'rational'
  | 'secret-affair'
  | 'bonus-book'
  | 'custom';

export interface MoodStampMeta {
  id: MoodStampId;
  label: string;
  shortLabel: string;
  jpLabel: string;
  accentHex: string;
  tintRgba: string;
  description: string;
}

export interface CastMember {
  name: string;
  role: string;
  initials: string;
}

export interface ShowEntry {
  id: string;
  index: number;
  title: string;
  originalTitle: string;
  year: number;
  kind: MediaKind;
  studio: string;
  director?: string;
  episodesWatched: number;
  totalEpisodes: number;
  minutesPerEpisode: number;
  status: WatchStatus;
  mood: MoodStampId;
  format: CardFormat;
  imageUrl?: string;
  fallbackImageUrl?: string;
  bannerUrl?: string;
  accentColor?: string;
  synopsis?: string;
  genres?: string[];
  anilistId?: number;
  tmdbId?: number;
  imdbId?: string;
  mediaType?: 'tv' | 'movie';
  trailer?: ShowTrailer | null;
  watchProviders?: ShowWatchProviders;
  airingStatus?: string;
  artKey?: PosterArtKey;
  quote: string;
  reflection: string;
  traits: string[];
  streaming: string[];
  cast: CastMember[];
  rating: number;
  lastUpdated: string;
  isPinnedByUser?: boolean;
  isFavoriteHero?: boolean;
}

export interface ShowTrailer {
  site: string;
  key: string;
  name?: string;
}

export interface WatchProviderBadge {
  name: string;
  logoPath?: string;
  kind: 'flatrate' | 'free' | 'rent' | 'buy';
}

export interface ShowWatchProviders {
  region: string;
  link?: string;
  providers: WatchProviderBadge[];
  fetchedAt: number;
}

export type DefaultWatchAction = 'ask' | 'stremio' | 'custom' | 'official';

export interface KisekiSettings {
  defaultWatchAction: DefaultWatchAction;
  customUrlTemplate: string;
  streamingRegion: string;
  anilistClientId: string;
  autoBackupEnabled?: boolean;
  desktopNotificationsEnabled?: boolean;
}

export interface AniListViewer {
  id: number;
  name: string;
  avatar?: string;
}

export interface AniListAuthState {
  token: string;
  user: AniListViewer | null;
  connectedAt: string;
  expiresAt?: number;
}

export interface RadarAiringRecord {
  showId: string;
  source: 'anilist' | 'tmdb';
  status?: string;
  nextEpisodeNumber?: number;
  nextEpisodeName?: string;
  nextAiringAtMs?: number;
  nextAirDateOnly?: boolean;
  lastAiredEpisodeNumber?: number;
  lastAiredAtMs?: number;
  fetchedAt: number;
}

export type RadarBucket = 'today' | 'week' | 'upcoming' | 'behind';
export type RadarFilter = 'all' | 'anime' | 'dramas' | 'behind';

export interface PlayerLaunchRequest {
  show: ShowEntry;
  mode: 'trailer' | 'local';
  trailerKey?: string;
  trailerSite?: string;
}

export interface AniListMedia {
  id: number;
  title: {
    romaji: string | null;
    english: string | null;
    native: string | null;
  };
  coverImage: {
    extraLarge: string | null;
    large: string | null;
    color: string | null;
  } | null;
  bannerImage: string | null;
  episodes: number | null;
  averageScore: number | null;
  seasonYear: number | null;
  genres: string[] | null;
  description: string | null;
  studios: {
    nodes: { name: string }[];
  } | null;
  trailer?: {
    id: string | null;
    site: string | null;
  } | null;
}

export interface TmdbTvResult {
  id: number;
  name: string;
  original_name?: string;
  poster_path: string | null;
  backdrop_path: string | null;
  first_air_date?: string;
  overview?: string;
  vote_average?: number;
  original_language?: string;
  origin_country?: string[];
  genre_ids?: number[];
}

export interface TmdbTvDetails extends TmdbTvResult {
  number_of_episodes?: number;
  episode_run_time?: number[];
  genres?: { id: number; name: string }[];
  networks?: { id: number; name: string }[];
}

export interface CsvPreviewRow {
  title: string;
  originalTitle: string;
  kind: MediaKind;
  episodesWatched: number;
  totalEpisodes: number;
  mood: MoodStampId;
  year: number;
  rating: number;
  status: WatchStatus;
}

export interface ArchiveStats {
  totalLogged: number;
  completedCount: number;
  watchingCount: number;
  plannedCount: number;
  hoursWatched: number;
  streakDays: number;
  avgProgress: number;
}

export interface MoodDnaItem {
  id: MoodStampId;
  label: string;
  jpLabel: string;
  accentHex: string;
  count: number;
  percentage: number;
}

export interface AppState {
  shows: ShowEntry[];
  pinnedQuoteShowId: string;
  favoriteHeroId: string;
  streakDays: number;
  lastLogDate: string;
}
