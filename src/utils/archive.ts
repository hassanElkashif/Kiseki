import { MOOD_MAP, MOOD_STAMPS } from '../data/seed';
import type {
  ArchiveStats,
  CsvPreviewRow,
  MediaKind,
  MoodDnaItem,
  MoodStampId,
  ShowEntry,
  WatchStatus,
} from '../types';

export function formatIndex(num: number): string {
  return String(Math.max(0, Math.floor(num))).padStart(2, '0');
}

export function formatEpisodeReadout(watched: number, total: number): string {
  const safeTotal = Math.max(1, Math.floor(total));
  const safeWatched = Math.min(Math.max(0, Math.floor(watched)), safeTotal);
  return `EP ${formatIndex(safeWatched)} / ${formatIndex(safeTotal)}`;
}

export function getProgressPercent(show: Pick<ShowEntry, 'episodesWatched' | 'totalEpisodes'>): number {
  const total = Math.max(1, show.totalEpisodes);
  return Math.round(Math.min(100, Math.max(0, (show.episodesWatched / total) * 100)));
}

export function deriveStatus(watched: number, total: number): WatchStatus {
  if (total > 0 && watched >= total) return 'completed';
  if (watched > 0) return 'watching';
  return 'planned';
}

export function stepEpisode(
  show: ShowEntry,
  delta: number,
  todayIso = new Date().toISOString().slice(0, 10)
): { show: ShowEntry; justCompleted: boolean } {
  const safeTotal = Math.max(1, show.totalEpisodes);
  const nextWatched = Math.min(safeTotal, Math.max(0, show.episodesWatched + delta));
  const nextStatus = deriveStatus(nextWatched, safeTotal);
  const justCompleted = show.status !== 'completed' && nextStatus === 'completed';

  return {
    show: {
      ...show,
      episodesWatched: nextWatched,
      status: nextStatus,
      lastUpdated: nextWatched !== show.episodesWatched ? todayIso : show.lastUpdated,
    },
    justCompleted,
  };
}

export function calculateStats(shows: ShowEntry[], streakDays: number): ArchiveStats {
  const totalLogged = shows.length;
  let completedCount = 0;
  let watchingCount = 0;
  let plannedCount = 0;
  let totalMinutes = 0;
  let progressSum = 0;

  for (const s of shows) {
    if (s.status === 'completed') completedCount += 1;
    else if (s.status === 'watching') watchingCount += 1;
    else if (s.status === 'planned' || s.status === 'paused') plannedCount += 1;

    totalMinutes += Math.max(0, s.episodesWatched) * Math.max(1, s.minutesPerEpisode || 24);
    progressSum += getProgressPercent(s);
  }

  return {
    totalLogged,
    completedCount,
    watchingCount,
    plannedCount,
    hoursWatched: Math.round(totalMinutes / 60),
    streakDays: Math.max(0, streakDays),
    avgProgress: totalLogged > 0 ? Math.round(progressSum / totalLogged) : 0,
  };
}

export function calculateMoodDNA(shows: ShowEntry[]): MoodDnaItem[] {
  const counts = new Map<MoodStampId, number>();
  for (const m of MOOD_STAMPS) {
    counts.set(m.id, 0);
  }

  for (const s of shows) {
    counts.set(s.mood, (counts.get(s.mood) ?? 0) + 1);
  }

  const total = Math.max(1, shows.length);
  return MOOD_STAMPS.map((m) => {
    const count = counts.get(m.id) ?? 0;
    return {
      id: m.id,
      label: m.label,
      jpLabel: m.jpLabel,
      accentHex: m.accentHex,
      count,
      percentage: shows.length === 0 ? 0 : Math.round((count / total) * 100),
    };
  }).sort((a, b) => b.count - a.count || b.percentage - a.percentage);
}

export function getSoulAuraPalette(shows: ShowEntry[]): {
  primary: string;
  secondary: string;
  tertiary: string;
  dominantMoodLabel: string;
} {
  const dna = calculateMoodDNA(shows);
  const first = dna[0] ? MOOD_MAP[dna[0].id] : MOOD_STAMPS[2];
  const second = dna[1] && dna[1].count > 0 ? MOOD_MAP[dna[1].id] : MOOD_STAMPS[0];
  const third = dna[2] && dna[2].count > 0 ? MOOD_MAP[dna[2].id] : MOOD_STAMPS[1];

  return {
    primary: first.accentHex,
    secondary: second.accentHex,
    tertiary: third.accentHex,
    dominantMoodLabel: first.label,
  };
}

const PRIORITY_GENRES = [
  'Action',
  'Romance',
  'Sci-Fi',
  'Mystery',
  'Slice of Life',
  'Drama',
  'Fantasy',
  'Thriller',
  'Comedy',
  'Psychological',
  'Adventure',
];

export function extractAvailableGenres(shows: ShowEntry[], limit = 10): string[] {
  const counts = new Map<string, { label: string; count: number }>();
  for (const show of shows) {
    const source = show.genres && show.genres.length > 0 ? show.genres : show.traits;
    for (const raw of source) {
      const label = raw.trim();
      if (!label) continue;
      const key = label.toLowerCase();
      const existing = counts.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        counts.set(key, { label, count: 1 });
      }
    }
  }

  const ordered: string[] = [];
  const used = new Set<string>();

  for (const preferred of PRIORITY_GENRES) {
    const key = preferred.toLowerCase();
    const match = counts.get(key);
    if (match) {
      ordered.push(match.label);
      used.add(key);
    }
  }

  const remaining = Array.from(counts.entries())
    .filter(([key]) => !used.has(key))
    .sort((a, b) => b[1].count - a[1].count || a[1].label.localeCompare(b[1].label))
    .map(([, v]) => v.label);

  return [...ordered, ...remaining].slice(0, limit);
}

export function filterShows(
  shows: ShowEntry[],
  moodFilter: MoodStampId | 'all',
  query = '',
  genreFilter = 'all'
): ShowEntry[] {
  const normalized = query.trim().toLowerCase();
  const normalizedGenre = genreFilter.trim().toLowerCase();
  return shows.filter((show) => {
    if (moodFilter !== 'all' && show.mood !== moodFilter) return false;
    if (normalizedGenre && normalizedGenre !== 'all') {
      const source = show.genres && show.genres.length > 0 ? show.genres : show.traits;
      const hasGenre = source.some((g) => g.trim().toLowerCase() === normalizedGenre);
      if (!hasGenre) return false;
    }
    if (!normalized) return true;
    const moodMeta = MOOD_MAP[show.mood];
    const haystack = [
      show.title,
      show.originalTitle,
      show.kind,
      show.studio,
      show.quote,
      show.reflection,
      moodMeta.label,
      moodMeta.jpLabel,
      ...(show.genres ?? []),
      ...show.traits,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(normalized);
  });
}

export function pickGachaShow(
  shows: ShowEntry[],
  mood: MoodStampId | 'all',
  seedValue?: number,
  excludeId?: string
): ShowEntry | null {
  const unwatched = shows.filter(
    (s) => s.status !== 'completed' && (mood === 'all' || s.mood === mood)
  );
  const fallbackPool =
    unwatched.length > 0
      ? unwatched
      : shows.filter((s) => mood === 'all' || s.mood === mood);

  if (fallbackPool.length === 0) return null;

  const filteredPool =
    excludeId && fallbackPool.length > 1
      ? fallbackPool.filter((s) => s.id !== excludeId)
      : fallbackPool;

  const rand =
    typeof seedValue === 'number'
      ? Math.min(0.9999, Math.max(0, seedValue))
      : Math.random();
  const idx = Math.floor(rand * filteredPool.length);
  return filteredPool[idx] ?? null;
}

function normalizeMood(raw: string): MoodStampId {
  const v = raw.trim().toLowerCase();
  if (v.includes('rain') || v.includes('melanch') || v.includes('sad')) {
    return 'melancholic-rain';
  }
  if (v.includes('yearn') || v.includes('burn') || v.includes('romance')) {
    return 'slow-burn-yearning';
  }
  if (v.includes('neon') || v.includes('cyber') || v.includes('action')) {
    return 'neon-adrenaline';
  }
  if (v.includes('cozy') || v.includes('solitude') || v.includes('slice')) {
    return 'cozy-solitude';
  }
  if (v.includes('mind') || v.includes('noir') || v.includes('thriller')) {
    return 'mind-bender';
  }
  return 'melancholic-rain';
}

function normalizeKind(raw: string): MediaKind {
  const v = raw.trim().toLowerCase();
  if (v.includes('k-drama') || v.includes('kdrama') || v.includes('korean')) {
    return 'K-Drama';
  }
  if (v.includes('c-drama') || v.includes('cdrama') || v.includes('chinese')) {
    return 'C-Drama';
  }
  if (v.includes('note')) return 'Visual Note';
  return 'Anime';
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseCsvImport(rawCsv: string): CsvPreviewRow[] {
  const lines = rawCsv
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) return [];

  const firstCells = splitCsvLine(lines[0]).map((c) => c.toLowerCase());
  const hasHeader = firstCells.some(
    (c) => c.includes('title') || c.includes('watched') || c.includes('episodes')
  );
  const dataLines = hasHeader ? lines.slice(1) : lines;

  const rows: CsvPreviewRow[] = [];
  for (const line of dataLines) {
    const cells = splitCsvLine(line);
    const title = cells[0];
    if (!title) continue;

    const originalTitle = cells[1] || title;
    const kind = normalizeKind(cells[2] || 'Anime');
    const totalEpisodes = Math.max(1, Number.parseInt(cells[4] || '12', 10) || 12);
    const watchedRaw = Number.parseInt(cells[3] || '0', 10);
    const episodesWatched = Math.min(totalEpisodes, Math.max(0, Number.isNaN(watchedRaw) ? 0 : watchedRaw));
    const mood = normalizeMood(cells[5] || '');
    const yearParsed = Number.parseInt(cells[6] || '2024', 10);
    const year = Number.isNaN(yearParsed) ? 2024 : yearParsed;
    const ratingParsed = Number.parseFloat(cells[7] || '8.5');
    const rating = Number.isNaN(ratingParsed)
      ? 8.5
      : Math.min(10, Math.max(1, Number(ratingParsed.toFixed(1))));

    rows.push({
      title,
      originalTitle,
      kind,
      episodesWatched,
      totalEpisodes,
      mood,
      year,
      rating,
      status: deriveStatus(episodesWatched, totalEpisodes),
    });
  }

  return rows;
}
