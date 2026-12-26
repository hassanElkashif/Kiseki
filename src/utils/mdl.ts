import { MOOD_MAP } from '../data/seed';
import type {
  MediaKind,
  MoodStampId,
  ShowEntry,
  TmdbTvDetails,
  TmdbTvResult,
  WatchStatus,
} from '../types';
import {
  fetchTmdbTvDetails,
  getTmdbApiKey,
  mapTmdbToNewShow,
  parseTmdbYear,
  searchTmdbTvWithStatus,
} from './tmdb';

export interface MdlRawEntry {
  title: string;
  status: WatchStatus;
  rawStatus?: string;
  episodesWatched: number;
  totalEpisodes?: number;
  score: number;
  countryOrType?: string;
  year?: number;
  isDropped: boolean;
}

export interface MdlParseResult {
  entries: MdlRawEntry[];
  droppedCount: number;
  source: 'csv' | 'paste';
}

export interface MdlResolvedEntry {
  raw: MdlRawEntry;
  details: TmdbTvDetails | null;
}

export interface MdlMatchProgress {
  current: number;
  total: number;
  title: string;
  matchedCount: number;
}

export interface MdlMergeResult {
  shows: ShowEntry[];
  added: number;
  updated: number;
  unmatched: number;
  affectedActiveShows: ShowEntry[];
  sampleTitles: string[];
}

const ASIAN_DRAMA_LANGS = new Set(['ko', 'zh', 'ja', 'th']);
const ASIAN_DRAMA_COUNTRIES = new Set(['KR', 'CN', 'TW', 'HK', 'JP', 'TH']);

const COUNTRY_KEYWORD_TO_CODE: { pattern: RegExp; codes: string[]; langs: string[] }[] = [
  { pattern: /\b(south\s*korea|korea|korean|k-?drama|kr)\b/i, codes: ['KR'], langs: ['ko'] },
  { pattern: /\b(china|chinese|mainland|c-?drama|cn)\b/i, codes: ['CN'], langs: ['zh'] },
  { pattern: /\b(taiwan|taiwanese|tw)\b/i, codes: ['TW'], langs: ['zh'] },
  { pattern: /\b(hong\s*kong|hk)\b/i, codes: ['HK'], langs: ['zh'] },
  { pattern: /\b(japan|japanese|j-?drama|jp)\b/i, codes: ['JP'], langs: ['ja'] },
  { pattern: /\b(thailand|thai|lakorn|th)\b/i, codes: ['TH'], langs: ['th'] },
];

export function normalizeDramaTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9\u3000-\u9fff\uac00-\ud7af]+/g, ' ')
    .trim();
}

export function mapMdlStatus(raw?: string | null): { status: WatchStatus; isDropped: boolean } {
  const s = (raw || '').trim().toLowerCase();
  if (!s) return { status: 'planned', isDropped: false };

  if (s === '1' || s.includes('currently watching') || s === 'watching' || s === 'current') {
    return { status: 'watching', isDropped: false };
  }
  if (s === '2' || s.includes('completed') || s === 'complete' || s === 'finished') {
    return { status: 'completed', isDropped: false };
  }
  if (s === '4' || s.includes('dropped') || s === 'drop') {
    return { status: 'dropped', isDropped: true };
  }
  if (
    s === '3' ||
    s === '5' ||
    s === '6' ||
    s.includes('plan') ||
    s.includes('on-hold') ||
    s.includes('on hold') ||
    s.includes('onhold') ||
    s.includes('hold') ||
    s.includes('paused') ||
    s.includes('backlog')
  ) {
    return { status: 'planned', isDropped: false };
  }

  return { status: 'planned', isDropped: false };
}

function parseProgressPair(raw?: string | null): { watched: number; total?: number } {
  if (!raw) return { watched: 0 };
  const text = raw.trim();
  const slashMatch = text.match(/(\d{1,4})\s*\/\s*(\d{1,4}|\?)/);
  if (slashMatch) {
    const watched = Math.max(0, Number.parseInt(slashMatch[1], 10) || 0);
    const total =
      slashMatch[2] !== '?' ? Math.max(0, Number.parseInt(slashMatch[2], 10) || 0) : undefined;
    return { watched, total: total && total > 0 ? total : undefined };
  }
  const singleMatch = text.match(/^(\d{1,4})$/);
  if (singleMatch) {
    return { watched: Math.max(0, Number.parseInt(singleMatch[1], 10) || 0) };
  }
  return { watched: 0 };
}

function parseScore(raw?: string | null): number {
  if (!raw) return 0;
  const cleaned = raw.trim().replace(/\/10$/, '');
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(cleaned)) return 0;
  const num = Number.parseFloat(cleaned);
  if (!Number.isFinite(num) || num <= 0 || num > 10) return 0;
  return Number(num.toFixed(1));
}

function parseYear(raw?: string | null): number | undefined {
  if (!raw) return undefined;
  const match = raw.match(/\b(19\d{2}|20[0-3]\d)\b/);
  if (!match) return undefined;
  const year = Number.parseInt(match[1], 10);
  return year >= 1980 && year <= 2035 ? year : undefined;
}

function isCountryOrTypeToken(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 26) return false;
  if (/^(drama|tv show|movie|special|web drama|mini series)$/i.test(trimmed)) return true;
  return COUNTRY_KEYWORD_TO_CODE.some((entry) => entry.pattern.test(trimmed));
}

function inferKindFromCountry(countryOrType?: string, details?: TmdbTvDetails | null): MediaKind {
  if (details) {
    const lang = (details.original_language || '').toLowerCase();
    const countries = (details.origin_country || []).map((c) => c.toUpperCase());
    if (lang === 'zh' || countries.includes('CN') || countries.includes('TW') || countries.includes('HK')) {
      return 'C-Drama';
    }
    // Keep MDL live-action dramas on TMDB Radar path (K-Drama / C-Drama)
    return 'K-Drama';
  }
  if (countryOrType && /\b(china|chinese|taiwan|taiwanese|hong\s*kong|c-?drama|cn|tw|hk)\b/i.test(countryOrType)) {
    return 'C-Drama';
  }
  return 'K-Drama';
}

function splitCsvLine(line: string, delimiter = ','): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function dedupeMdlEntries(entries: MdlRawEntry[]): MdlRawEntry[] {
  const map = new Map<string, MdlRawEntry>();
  for (const entry of entries) {
    const key = normalizeDramaTitle(entry.title);
    if (!key) continue;
    const prev = map.get(key);
    if (!prev) {
      map.set(key, entry);
      continue;
    }
    map.set(key, {
      ...prev,
      status: prev.status === 'watching' || entry.status === 'watching'
        ? 'watching'
        : entry.status,
      episodesWatched: Math.max(prev.episodesWatched, entry.episodesWatched),
      totalEpisodes: entry.totalEpisodes || prev.totalEpisodes,
      score: Math.max(prev.score, entry.score),
      countryOrType: entry.countryOrType || prev.countryOrType,
      year: entry.year || prev.year,
      isDropped: prev.isDropped && entry.isDropped,
    });
  }
  return Array.from(map.values());
}

export function parseMdlCsv(rawCsv: string, includeDropped = false): MdlParseResult {
  const lines = rawCsv
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return { entries: [], droppedCount: 0, source: 'csv' };
  }

  const headerLine = lines[0];
  const delimiter = headerLine.includes('\t') && !headerLine.includes(',') ? '\t' : ',';
  const headers = splitCsvLine(headerLine, delimiter).map((h) =>
    h.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
  );

  const findCol = (patterns: RegExp[]) =>
    headers.findIndex((h) => patterns.some((re) => re.test(h)));

  const titleIdx = findCol([/^title$/, /^series title$/, /^name$/, /^drama$/, /^show$/, /title/]);
  const statusIdx = findCol([/^status$/, /my status/, /watch status/, /list status/, /status/]);
  const scoreIdx = findCol([/^score$/, /^my score$/, /^rating$/, /score/, /rating/]);
  const progressIdx = findCol([
    /episodes seen/,
    /watched episodes/,
    /my watched/,
    /^progress$/,
    /^watched$/,
    /^seen$/,
    /^ep$/,
  ]);
  const totalEpIdx = findCol([/total episodes/, /series episodes/, /^episodes$/, /^eps$/]);
  const countryIdx = findCol([/^country$/, /^origin$/, /^region$/, /country/]);
  const typeIdx = findCol([/^type$/, /format/, /media type/]);
  const yearIdx = findCol([/^year$/, /release year/, /aired/]);

  if (titleIdx === -1) {
    return { entries: [], droppedCount: 0, source: 'csv' };
  }

  const parsed: MdlRawEntry[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cols = splitCsvLine(lines[i], delimiter);
    const title = (cols[titleIdx] || '').trim();
    if (!title || /^(title|name|drama)$/i.test(title)) continue;

    const rawStatus = statusIdx >= 0 ? cols[statusIdx] : '';
    const { status, isDropped } = mapMdlStatus(rawStatus);
    const progressSource = progressIdx >= 0 ? cols[progressIdx] : '';
    const prog = parseProgressPair(progressSource);
    const rawTotal = totalEpIdx >= 0 && totalEpIdx !== progressIdx ? cols[totalEpIdx] : '';
    const totalFromCol = rawTotal ? Number.parseInt(rawTotal, 10) : undefined;
    const totalEpisodes =
      prog.total || (totalFromCol && Number.isFinite(totalFromCol) && totalFromCol > 0 ? totalFromCol : undefined);

    const watched =
      status === 'completed' && totalEpisodes && prog.watched === 0
        ? totalEpisodes
        : prog.watched;

    const country = countryIdx >= 0 ? cols[countryIdx] : '';
    const type = typeIdx >= 0 ? cols[typeIdx] : '';
    const countryOrType = [country, type].filter(Boolean).join(' · ') || undefined;

    parsed.push({
      title,
      status,
      rawStatus: rawStatus || undefined,
      episodesWatched: watched,
      totalEpisodes,
      score: scoreIdx >= 0 ? parseScore(cols[scoreIdx]) : 0,
      countryOrType,
      year: yearIdx >= 0 ? parseYear(cols[yearIdx]) : undefined,
      isDropped,
    });
  }

  const deduped = dedupeMdlEntries(parsed);
  const droppedCount = deduped.filter((e) => e.isDropped).length;
  const entries = includeDropped ? deduped : deduped.filter((e) => !e.isDropped);
  return { entries, droppedCount, source: 'csv' };
}

function parseTabSeparatedMdlRow(line: string): MdlRawEntry | null {
  const cells = line.split('\t').map((c) => c.trim()).filter(Boolean);
  if (cells.length < 2) return null;

  let title = '';
  let rawStatus = '';
  let status: WatchStatus = 'planned';
  let isDropped = false;
  let episodesWatched = 0;
  let totalEpisodes: number | undefined;
  let score = 0;
  let year: number | undefined;
  const countryParts: string[] = [];

  for (const cell of cells) {
    if (/^#?\d{1,3}$/.test(cell) && !title) {
      // Skip row index like "1", "02"
      continue;
    }
    if (/^(currently watching|watching|completed|plan to watch|planning|on-?hold|dropped)$/i.test(cell)) {
      rawStatus = cell;
      const mapped = mapMdlStatus(cell);
      status = mapped.status;
      isDropped = mapped.isDropped;
      continue;
    }
    if (/^\d{1,4}\s*\/\s*(\d{1,4}|\?)$/.test(cell)) {
      const prog = parseProgressPair(cell);
      episodesWatched = prog.watched;
      totalEpisodes = prog.total;
      continue;
    }
    if (/^(19\d{2}|20[0-3]\d)$/.test(cell)) {
      year = parseYear(cell);
      continue;
    }
    if (isCountryOrTypeToken(cell)) {
      countryParts.push(cell);
      continue;
    }
    const maybeScore = parseScore(cell);
    if (maybeScore > 0 && title) {
      score = maybeScore;
      continue;
    }
    if (!title && cell.length >= 2) {
      title = cell;
    }
  }

  if (!title) return null;
  if (status === 'completed' && totalEpisodes && episodesWatched === 0) {
    episodesWatched = totalEpisodes;
  }

  return {
    title,
    status,
    rawStatus: rawStatus || undefined,
    episodesWatched,
    totalEpisodes,
    score,
    countryOrType: countryParts.length > 0 ? countryParts.join(' · ') : undefined,
    year,
    isDropped,
  };
}

function parseSinglePasteLine(rawLine: string): MdlRawEntry | null {
  let line = rawLine
    .replace(/^\s*(?:\d+[.)]\s+|[-*•]\s+)/, '')
    .trim();
  if (!line || line.length < 2) return null;

  // Skip common copied table header lines
  if (/^(title|#|no\.?)\s*[,|\t]/i.test(line) && /status|score|progress/i.test(line)) {
    return null;
  }

  let rawStatus: string | undefined;
  let status: WatchStatus = 'planned';
  let isDropped = false;

  const statusMatch = line.match(
    /[\[(|\-–·,\s]*(currently watching|plan to watch|on-?hold|completed|watching|dropped|paused)[\])|\-–·,\s]*$/i
  );
  if (statusMatch) {
    rawStatus = statusMatch[1];
    const mapped = mapMdlStatus(rawStatus);
    status = mapped.status;
    isDropped = mapped.isDropped;
    line = line.replace(statusMatch[0], ' ').trim();
  }

  let episodesWatched = 0;
  let totalEpisodes: number | undefined;
  const progMatch = line.match(/(\d{1,4})\s*\/\s*(\d{1,4}|\?)/);
  if (progMatch) {
    const prog = parseProgressPair(progMatch[0]);
    episodesWatched = prog.watched;
    totalEpisodes = prog.total;
    if (!rawStatus && prog.total && prog.watched >= prog.total) {
      status = 'completed';
    } else if (!rawStatus && prog.watched > 0) {
      status = 'watching';
    }
    line = line.replace(progMatch[0], ' ').trim();
  } else {
    const epMatch = line.match(/\bep(?:isode)?\.?\s*(\d{1,4})\b/i);
    if (epMatch) {
      episodesWatched = Math.max(0, Number.parseInt(epMatch[1], 10) || 0);
      if (!rawStatus && episodesWatched > 0) status = 'watching';
      line = line.replace(epMatch[0], ' ').trim();
    }
  }

  let year: number | undefined;
  const yearMatch = line.match(/\((19\d{2}|20[0-3]\d)\)/);
  if (yearMatch) {
    year = parseYear(yearMatch[1]);
    line = line.replace(yearMatch[0], ' ').trim();
  }

  const title = line
    .replace(/[\s\-–|·:,]+$/g, '')
    .replace(/^[\s\-–|·:,]+/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (!title || title.length < 2) return null;

  return {
    title,
    status,
    rawStatus,
    episodesWatched,
    totalEpisodes,
    score: 0,
    year,
    isDropped,
  };
}

export function parseMdlSmartPaste(rawText: string, includeDropped = false): MdlParseResult {
  const trimmed = rawText.replace(/^\uFEFF/, '').trim();
  if (!trimmed) {
    return { entries: [], droppedCount: 0, source: 'paste' };
  }

  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  // If user pasted a CSV with header row directly into the textarea
  if (
    lines.length >= 2 &&
    lines[0].includes(',') &&
    /title|drama|name/i.test(lines[0]) &&
    /status|score|episode|progress|country/i.test(lines[0])
  ) {
    const csvResult = parseMdlCsv(trimmed, includeDropped);
    if (csvResult.entries.length > 0 || csvResult.droppedCount > 0) {
      return { ...csvResult, source: 'paste' };
    }
  }

  const parsed: MdlRawEntry[] = [];
  for (const line of lines) {
    if (line.includes('\t')) {
      const row = parseTabSeparatedMdlRow(line);
      if (row) {
        parsed.push(row);
        continue;
      }
    }
    const single = parseSinglePasteLine(line);
    if (single) {
      parsed.push(single);
    }
  }

  const deduped = dedupeMdlEntries(parsed);
  const droppedCount = deduped.filter((e) => e.isDropped).length;
  const entries = includeDropped ? deduped : deduped.filter((e) => !e.isDropped);
  return { entries, droppedCount, source: 'paste' };
}

export function pickBestDramaTmdbMatch(
  results: TmdbTvResult[],
  entry: Pick<MdlRawEntry, 'title' | 'year' | 'countryOrType'>
): TmdbTvResult | null {
  if (results.length === 0) return null;

  const targetNorm = normalizeDramaTitle(entry.title);
  const hintedCountry = COUNTRY_KEYWORD_TO_CODE.find((c) =>
    entry.countryOrType ? c.pattern.test(entry.countryOrType) : false
  );

  let best = results[0];
  let bestScore = -1;

  for (const candidate of results) {
    let score = 0;
    const candNameNorm = normalizeDramaTitle(candidate.name || '');
    const candOrigNorm = normalizeDramaTitle(candidate.original_name || '');
    const lang = (candidate.original_language || '').toLowerCase();
    const countries = (candidate.origin_country || []).map((c) => c.toUpperCase());
    const candYear = parseTmdbYear(candidate.first_air_date);

    if (candNameNorm && candNameNorm === targetNorm) score += 60;
    else if (candOrigNorm && candOrigNorm === targetNorm) score += 58;
    else if (
      targetNorm &&
      (candNameNorm.includes(targetNorm) || targetNorm.includes(candNameNorm))
    ) {
      score += 20;
    }

    // Prioritize Korean, Chinese, Japanese, Taiwanese, and Thai dramas
    if (ASIAN_DRAMA_LANGS.has(lang) || countries.some((c) => ASIAN_DRAMA_COUNTRIES.has(c))) {
      score += 45;
    }

    // Extra boost when country/origin matches hint from MDL
    if (hintedCountry) {
      if (
        hintedCountry.langs.includes(lang) ||
        countries.some((c) => hintedCountry.codes.includes(c))
      ) {
        score += 25;
      }
    }

    if (entry.year && candYear) {
      if (candYear === entry.year) score += 30;
      else if (Math.abs(candYear - entry.year) === 1) score += 10;
    }

    if (candidate.poster_path) score += 8;
    if (candidate.backdrop_path) score += 5;

    if (score > bestScore) {
      bestScore = score;
      best = candidate;
    }
  }

  return best;
}

export function deriveMoodFromTmdbGenres(genres?: string[] | null): MoodStampId {
  const joined = (genres || []).join(' ').toLowerCase();
  if (/mystery|crime|thriller/.test(joined)) return 'mind-bender';
  if (/action|sci-fi|fantasy|adventure/.test(joined)) return 'neon-adrenaline';
  if (/comedy|family|kids/.test(joined)) return 'cozy-solitude';
  if (/romance|drama/.test(joined)) return 'slow-burn-yearning';
  return 'melancholic-rain';
}

export function mergeMdlEntriesIntoShows(
  existingShows: ShowEntry[],
  resolved: MdlResolvedEntry[],
  todayIso = new Date().toISOString().slice(0, 10)
): MdlMergeResult {
  const nextShows = [...existingShows];
  const affectedActiveShows: ShowEntry[] = [];
  const sampleTitles: string[] = [];
  let added = 0;
  let updated = 0;
  let unmatched = 0;

  for (const item of resolved) {
    const { raw, details } = item;
    if (!details) unmatched += 1;

    const rawNorm = normalizeDramaTitle(raw.title);
    const detailsNorm = details?.name ? normalizeDramaTitle(details.name) : '';

    const existingIdx = nextShows.findIndex((s) => {
      if (details && s.tmdbId && s.tmdbId === details.id) return true;
      const showNorm = normalizeDramaTitle(s.title);
      if (showNorm && showNorm === rawNorm) return true;
      if (detailsNorm && showNorm && showNorm === detailsNorm) return true;
      return false;
    });

    if (existingIdx >= 0) {
      const existing = nextShows[existingIdx];
      const realTotal =
        (details?.number_of_episodes && details.number_of_episodes > 0
          ? details.number_of_episodes
          : undefined) ||
        raw.totalEpisodes ||
        existing.totalEpisodes;
      const nextWatched =
        raw.status === 'completed'
          ? realTotal
          : Math.min(realTotal, Math.max(existing.episodesWatched, raw.episodesWatched));
      const nextStatus: WatchStatus =
        raw.status === 'completed' || (realTotal > 0 && nextWatched >= realTotal)
          ? 'completed'
          : raw.status;

      // Preserve existing custom quotes, moods, and reflections!
      const updatedEntry: ShowEntry = {
        ...existing,
        tmdbId: existing.tmdbId || details?.id,
        imageUrl:
          existing.imageUrl ||
          (details?.poster_path
            ? `https://image.tmdb.org/t/p/w780${details.poster_path}`
            : undefined),
        bannerUrl:
          existing.bannerUrl ||
          (details?.backdrop_path
            ? `https://image.tmdb.org/t/p/w1280${details.backdrop_path}`
            : undefined),
        synopsis: existing.synopsis || details?.overview?.trim() || undefined,
        genres:
          existing.genres && existing.genres.length > 0
            ? existing.genres
            : details?.genres?.map((g) => g.name).slice(0, 4),
        totalEpisodes: realTotal,
        episodesWatched: nextWatched,
        status: nextStatus,
        rating: raw.score > 0 ? raw.score : existing.rating,
        lastUpdated: todayIso,
      };
      nextShows[existingIdx] = updatedEntry;
      updated += 1;
      if (sampleTitles.length < 4) sampleTitles.push(updatedEntry.title);
      if (
        (updatedEntry.status === 'watching' || updatedEntry.status === 'planned') &&
        updatedEntry.tmdbId
      ) {
        affectedActiveShows.push(updatedEntry);
      }
      continue;
    }

    const kind = inferKindFromCountry(raw.countryOrType, details);
    const derivedMood = deriveMoodFromTmdbGenres(details?.genres?.map((g) => g.name));

    let newShow: ShowEntry;
    if (details) {
      const base = mapTmdbToNewShow(details, derivedMood, nextShows.length + 1, 'poster');
      const totalEpisodes =
        details.number_of_episodes && details.number_of_episodes > 0
          ? details.number_of_episodes
          : raw.totalEpisodes || base.totalEpisodes;
      const watched =
        raw.status === 'completed'
          ? totalEpisodes
          : Math.min(totalEpisodes, Math.max(0, raw.episodesWatched));
      newShow = {
        ...base,
        kind,
        episodesWatched: watched,
        totalEpisodes,
        status: raw.status,
        rating: raw.score > 0 ? raw.score : base.rating,
        lastUpdated: todayIso,
        streaming: ['MDL Import'],
      };
    } else {
      const totalEpisodes = raw.totalEpisodes || 16;
      const watched =
        raw.status === 'completed'
          ? totalEpisodes
          : Math.min(totalEpisodes, Math.max(0, raw.episodesWatched));
      const slug = rawNorm.replace(/\s+/g, '-') || `drama-${Date.now()}`;
      newShow = {
        id: `mdl-${slug}-${Date.now()}-${added}`,
        index: nextShows.length + 1,
        title: raw.title,
        originalTitle: raw.title,
        year: raw.year || new Date().getFullYear(),
        kind,
        studio: 'MyDramaList Import',
        episodesWatched: watched,
        totalEpisodes,
        minutesPerEpisode: 60,
        status: raw.status,
        mood: 'slow-burn-yearning',
        format: added % 3 === 0 ? 'cluster' : 'poster',
        artKey: 'custom',
        quote: `Imported from MyDramaList — ${raw.year || new Date().getFullYear()}.`,
        reflection: 'Added from MDL import (TMDB match not found yet).',
        traits: [MOOD_MAP['slow-burn-yearning'].shortLabel, kind],
        streaming: ['MDL Import'],
        cast: [{ name: kind, role: 'Series', initials: raw.title.slice(0, 2).toUpperCase() }],
        rating: raw.score > 0 ? raw.score : 8.0,
        lastUpdated: todayIso,
        isPinnedByUser: true,
      };
    }

    nextShows.push(newShow);
    added += 1;
    if (sampleTitles.length < 4) sampleTitles.push(newShow.title);
    if ((newShow.status === 'watching' || newShow.status === 'planned') && newShow.tmdbId) {
      affectedActiveShows.push(newShow);
    }
  }

  return {
    shows: nextShows.map((s, idx) => ({ ...s, index: idx + 1 })),
    added,
    updated,
    unmatched,
    affectedActiveShows,
    sampleTitles,
  };
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = globalThis.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      globalThis.clearTimeout(timer);
      resolve();
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export async function matchMdlEntriesWithTmdb(
  entries: MdlRawEntry[],
  options: {
    onProgress?: (progress: MdlMatchProgress) => void;
    signal?: AbortSignal;
    delayMs?: number;
  } = {}
): Promise<{ resolved: MdlResolvedEntry[]; missingKey: boolean; aborted: boolean }> {
  const { onProgress, signal, delayMs = 240 } = options;
  const hasKey = Boolean(getTmdbApiKey());
  const resolved: MdlResolvedEntry[] = [];
  let matchedCount = 0;

  if (!hasKey) {
    return {
      resolved: entries.map((raw) => ({ raw, details: null })),
      missingKey: true,
      aborted: false,
    };
  }

  for (let i = 0; i < entries.length; i += 1) {
    if (signal?.aborted) {
      return { resolved, missingKey: false, aborted: true };
    }
    const raw = entries[i];
    onProgress?.({
      current: i + 1,
      total: entries.length,
      title: raw.title,
      matchedCount,
    });

    const searchRes = await searchTmdbTvWithStatus(raw.title, signal);
    if (signal?.aborted) {
      return { resolved, missingKey: false, aborted: true };
    }
    if (searchRes.missingKey) {
      // Fill remaining without spamming
      for (let j = i; j < entries.length; j += 1) {
        resolved.push({ raw: entries[j], details: null });
      }
      return { resolved, missingKey: true, aborted: false };
    }

    const best = pickBestDramaTmdbMatch(searchRes.items, raw);
    let details: TmdbTvDetails | null = null;
    if (best) {
      const full = await fetchTmdbTvDetails(best.id, signal);
      details = full || best;
      matchedCount += 1;
    }

    resolved.push({ raw, details });
    if (i < entries.length - 1) {
      await sleep(delayMs, signal);
    }
  }

  return { resolved, missingKey: false, aborted: false };
}
