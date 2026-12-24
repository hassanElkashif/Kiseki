import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import { ArrowUpRight, Loader2, Plus, Search, X } from 'lucide-react';
import { MOOD_STAMPS } from '../data/seed';
import type {
  AniListMedia,
  CardFormat,
  MediaKind,
  MoodStampId,
  ShowEntry,
  TmdbTvResult,
} from '../types';
import {
  getPreferredAniListTitle,
  getSafeHexColor,
  mapAniListToNewShow,
  searchAniListMediaWithStatus,
} from '../utils/anilist';
import {
  buildTmdbImageUrl,
  detectDramaKind,
  fetchTmdbTvDetails,
  mapTmdbToNewShow,
  parseTmdbYear,
  searchTmdbTvWithStatus,
} from '../utils/tmdb';
import { deriveStatus } from '../utils/archive';

interface PinModalProps {
  shows?: ShowEntry[];
  nextIndex: number;
  onClose: () => void;
  onCreateShow: (entry: ShowEntry) => void;
  onSelectShow?: (showId: string) => void;
}

type PinTab = 'anilist' | 'tmdb' | 'custom';

const KINDS: MediaKind[] = ['Anime', 'K-Drama', 'C-Drama', 'Visual Note'];
const FORMATS: { id: CardFormat; label: string }[] = [
  { id: 'poster', label: 'Poster (2:3)' },
  { id: 'still', label: 'Cinema Still (16:9)' },
  { id: 'cluster', label: 'Compact Tile' },
];

export function PinModal({
  shows = [],
  nextIndex,
  onClose,
  onCreateShow,
  onSelectShow,
}: PinModalProps) {
  const [tab, setTab] = useState<PinTab>('anilist');

  // Shared live search state
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchFailed, setSearchFailed] = useState(false);
  const [searchErrorText, setSearchErrorText] = useState('');
  const [hasSearched, setHasSearched] = useState(false);
  const [brokenThumbs, setBrokenThumbs] = useState<Record<string, boolean>>({});
  const searchInputRef = useRef<HTMLInputElement>(null);

  // AniList results & selection
  const [anilistResults, setAnilistResults] = useState<AniListMedia[]>([]);
  const [selectedAniList, setSelectedAniList] = useState<AniListMedia | null>(null);

  // TMDB results & selection
  const [tmdbResults, setTmdbResults] = useState<TmdbTvResult[]>([]);
  const [selectedTmdb, setSelectedTmdb] = useState<TmdbTvResult | null>(null);
  const [isPinningTmdb, setIsPinningTmdb] = useState(false);

  // Shared Mood + Format
  const [mood, setMood] = useState<MoodStampId>('melancholic-rain');
  const [format, setFormat] = useState<CardFormat>('poster');

  // Custom entry state
  const [title, setTitle] = useState('');
  const [originalTitle, setOriginalTitle] = useState('');
  const [kind, setKind] = useState<MediaKind>('Anime');
  const [totalEpisodes, setTotalEpisodes] = useState('12');
  const [episodesWatched, setEpisodesWatched] = useState('0');
  const [quote, setQuote] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [error, setError] = useState('');

  const existingByAniListId = useMemo(() => {
    const map = new Map<number, ShowEntry>();
    for (const s of shows) {
      if (s.anilistId) map.set(s.anilistId, s);
    }
    return map;
  }, [shows]);

  const existingByTmdbId = useMemo(() => {
    const map = new Map<number, ShowEntry>();
    for (const s of shows) {
      if (s.tmdbId) map.set(s.tmdbId, s);
    }
    return map;
  }, [shows]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (tab === 'anilist' || tab === 'tmdb') {
      searchInputRef.current?.focus();
    }
    setSelectedAniList(null);
    setSelectedTmdb(null);
    setSearchFailed(false);
    setSearchErrorText('');
    setHasSearched(false);
  }, [tab]);

  useEffect(() => {
    if (tab !== 'anilist' && tab !== 'tmdb') return;
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setAnilistResults([]);
      setTmdbResults([]);
      setIsSearching(false);
      setSearchFailed(false);
      setSearchErrorText('');
      setHasSearched(false);
      return;
    }

    const controller = new AbortController();
    setIsSearching(true);
    setSearchFailed(false);
    setSearchErrorText('');

    const timer = window.setTimeout(async () => {
      if (tab === 'anilist') {
        const res = await searchAniListMediaWithStatus(trimmed, 8, controller.signal);
        if (controller.signal.aborted) return;
        setAnilistResults(res.items);
        setSearchFailed(res.failed);
        setHasSearched(true);
        setIsSearching(false);
      } else {
        const res = await searchTmdbTvWithStatus(trimmed, controller.signal);
        if (controller.signal.aborted) return;
        setTmdbResults(res.items);
        setSearchFailed(res.failed);
        setSearchErrorText(
          res.missingKey
            ? 'VITE_TMDB_API_KEY is not configured in the environment.'
            : res.errorMessage || 'Check console for exact TMDB error details.'
        );
        setHasSearched(true);
        setIsSearching(false);
      }
    }, 350);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery, tab]);

  const handlePinSelected = async () => {
    if (tab === 'anilist' && selectedAniList) {
      const existing = existingByAniListId.get(selectedAniList.id);
      if (existing) {
        onSelectShow?.(existing.id);
        onClose();
        return;
      }
      const entry = mapAniListToNewShow(selectedAniList, mood, nextIndex, format);
      onCreateShow(entry);
      onClose();
      return;
    }

    if (tab === 'tmdb' && selectedTmdb) {
      const existing = existingByTmdbId.get(selectedTmdb.id);
      if (existing) {
        onSelectShow?.(existing.id);
        onClose();
        return;
      }
      setIsPinningTmdb(true);
      const details = await fetchTmdbTvDetails(selectedTmdb.id);
      const entry = mapTmdbToNewShow(details || selectedTmdb, mood, nextIndex, format);
      setIsPinningTmdb(false);
      onCreateShow(entry);
      onClose();
    }
  };

  const handleCustomSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Please enter a title for this entry.');
      return;
    }

    const total = Math.max(1, Number.parseInt(totalEpisodes, 10) || 12);
    const watched = Math.min(total, Math.max(0, Number.parseInt(episodesWatched, 10) || 0));
    const slug = `${cleanTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`;

    const entry: ShowEntry = {
      id: slug,
      index: nextIndex,
      title: cleanTitle,
      originalTitle: originalTitle.trim() || cleanTitle,
      year: new Date().getFullYear(),
      kind,
      studio: kind === 'Visual Note' ? 'Personal Pin' : 'Independent',
      episodesWatched: watched,
      totalEpisodes: total,
      minutesPerEpisode: kind === 'K-Drama' || kind === 'C-Drama' ? 60 : 24,
      status: deriveStatus(watched, total),
      mood,
      format,
      imageUrl: imageUrl.trim() || undefined,
      artKey: 'custom',
      quote: quote.trim() || 'A quiet frame saved before the feeling slipped away.',
      reflection: 'Pinned directly to the Kiseki archive.',
      traits: [MOOD_STAMPS.find((m) => m.id === mood)?.shortLabel || 'Archive', kind],
      streaming: ['Personal Library'],
      cast: [{ name: 'Curator', role: 'Note', initials: 'KS' }],
      rating: 9.0,
      lastUpdated: new Date().toISOString().slice(0, 10),
      isPinnedByUser: true,
    };

    onCreateShow(entry);
    onClose();
  };

  const hasSelection = (tab === 'anilist' && Boolean(selectedAniList)) || (tab === 'tmdb' && Boolean(selectedTmdb));
  const selectedExisting =
    tab === 'anilist' && selectedAniList
      ? existingByAniListId.get(selectedAniList.id)
      : tab === 'tmdb' && selectedTmdb
        ? existingByTmdbId.get(selectedTmdb.id)
        : undefined;
  const selectedAccent =
    tab === 'anilist' && selectedAniList
      ? getSafeHexColor(selectedAniList.coverImage?.color) || '#A78BFA'
      : '#A78BFA';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pin-modal-title"
    >
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="absolute inset-0 bg-[#050507]/80 backdrop-blur-md"
      />

      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10, scale: 0.985 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        className="kiseki-glass relative z-10 w-full max-w-[560px] max-h-[90vh] overflow-y-auto rounded-[24px] p-6 sm:p-7 flex flex-col gap-5"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] pb-4">
          <div>
            <p className="kiseki-mono text-[10px] uppercase tracking-[0.2em] text-[#9CA3AF]">
              New Archive Entry
            </p>
            <h2
              id="pin-modal-title"
              className="text-2xl font-semibold tracking-[-0.025em] text-[#F4F4F5] mt-1"
            >
              Pin to{' '}
              <span className="kiseki-serif italic font-normal text-[#A78BFA]">
                Board
              </span>
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close pin modal"
            className="h-8 w-8 rounded-full hover:bg-white/[0.08] flex items-center justify-center text-[#9CA3AF] hover:text-[#F4F4F5] transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>

        {/* Mode Switcher */}
        <div
          role="tablist"
          aria-label="Add entry mode"
          className="inline-flex self-start flex-wrap rounded-full bg-[#0B0B0F] border border-white/[0.08] p-1 gap-1"
        >
          {(
            [
              { id: 'anilist', label: 'Search AniList' },
              { id: 'tmdb', label: 'Search TMDB' },
              { id: 'custom', label: 'Custom Entry' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              className={`rounded-full px-3.5 py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${
                tab === item.id
                  ? 'bg-white/[0.11] text-[#F4F4F5] border border-white/[0.16]'
                  : 'text-[#9CA3AF] hover:text-[#F4F4F5] border border-transparent'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab === 'anilist' || tab === 'tmdb' ? (
          <div className="flex flex-col gap-4">
            {/* Search Input */}
            <div className="relative flex items-center rounded-xl bg-[#0B0B0F] border border-white/[0.1] px-3.5 py-2.5 focus-within:border-[#A78BFA]/60 transition-colors">
              <Search className="h-4 w-4 text-[#A78BFA]/85 shrink-0 mr-2.5" strokeWidth={1.5} />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSelectedAniList(null);
                  setSelectedTmdb(null);
                }}
                placeholder={
                  tab === 'anilist'
                    ? 'Search anime (e.g. Cowboy Bebop, Steins;Gate)...'
                    : 'Search K-Drama / C-Drama / TV (e.g. My Mister, Crash Landing)...'
                }
                className="w-full bg-transparent text-[14px] text-[#F4F4F5] placeholder:text-[#71717A] focus:outline-none"
              />
              {isSearching && (
                <Loader2
                  className="h-4 w-4 text-[#9CA3AF] animate-spin shrink-0 ml-2"
                  strokeWidth={1.5}
                />
              )}
              {!isSearching && searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedAniList(null);
                    setSelectedTmdb(null);
                  }}
                  aria-label="Clear search"
                  className="text-[#9CA3AF] hover:text-[#F4F4F5] ml-2 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={1.5} />
                </button>
              )}
            </div>

            {/* Results List */}
            {!hasSelection && (
              <div className="max-h-[280px] overflow-y-auto rounded-xl border border-white/[0.07] bg-[#0B0B0F]/70 divide-y divide-white/[0.05]">
                {searchQuery.trim().length < 2 ? (
                  <div className="py-10 px-4 text-center">
                    <p className="kiseki-serif italic text-[19px] text-[#D4D4D8]">
                      {tab === 'anilist'
                        ? 'Search live catalog from AniList'
                        : 'Search live TV & drama catalog from TMDB'}
                    </p>
                    <p className="kiseki-mono text-[10px] uppercase tracking-[0.16em] text-[#9CA3AF] mt-1.5">
                      Posters, banners, native titles &amp; episode counts auto-bind
                    </p>
                  </div>
                ) : isSearching && (tab === 'anilist' ? anilistResults : tmdbResults).length === 0 ? (
                  <div className="py-10 flex items-center justify-center gap-2 text-[#9CA3AF] text-[12px]">
                    <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
                    <span>Querying {tab === 'anilist' ? 'AniList' : 'TMDB'}...</span>
                  </div>
                ) : searchFailed ? (
                  <div className="py-10 px-4 text-center">
                    <p className="kiseki-serif italic text-[19px] text-[#D4D4D8]">
                      {tab === 'anilist'
                        ? 'AniList could not be reached'
                        : 'TMDB request could not complete'}
                    </p>
                    <p className="kiseki-mono text-[10px] uppercase tracking-[0.12em] text-[#9CA3AF] mt-1.5">
                      {tab === 'anilist'
                        ? 'Try again shortly or switch to Custom Entry'
                        : searchErrorText}
                    </p>
                  </div>
                ) : hasSearched && (tab === 'anilist' ? anilistResults : tmdbResults).length === 0 ? (
                  <div className="py-10 px-4 text-center">
                    <p className="kiseki-serif italic text-[19px] text-[#D4D4D8]">
                      No matches for “{searchQuery.trim()}”
                    </p>
                  </div>
                ) : tab === 'anilist' ? (
                  anilistResults.map((item) => {
                    const displayTitle = getPreferredAniListTitle(item);
                    const nativeTitle = item.title.native || item.title.romaji || '';
                    const thumb = item.coverImage?.large || item.coverImage?.extraLarge;
                    const accent = getSafeHexColor(item.coverImage?.color) || '#A78BFA';
                    const existing = existingByAniListId.get(item.id);
                    const key = `al-${item.id}`;
                    const showFallback = !thumb || brokenThumbs[key];

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedAniList(item)}
                        className="w-full flex items-center gap-3.5 px-3 py-2.5 text-left hover:bg-white/[0.05] transition-colors cursor-pointer"
                      >
                        <div className="h-14 w-10 rounded-md overflow-hidden border border-white/[0.08] bg-[#14141A] shrink-0 flex items-center justify-center">
                          {showFallback ? (
                            <span
                              className="kiseki-mono text-[9px] uppercase"
                              style={{ color: accent }}
                            >
                              {displayTitle.slice(0, 2)}
                            </span>
                          ) : (
                            <img
                              src={thumb}
                              alt={displayTitle}
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setBrokenThumbs((prev) => ({ ...prev, [key]: true }))
                              }
                              className="h-full w-full object-cover"
                            />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-[13.5px] font-medium text-[#F4F4F5] truncate">
                              {displayTitle}
                            </span>
                            <span
                              className="h-1.5 w-1.5 rounded-full shrink-0"
                              style={{ backgroundColor: accent }}
                              aria-hidden="true"
                            />
                          </div>
                          {nativeTitle && nativeTitle !== displayTitle && (
                            <p className="text-[11px] text-[#9CA3AF] truncate mt-0.5">
                              {nativeTitle}
                            </p>
                          )}
                          <p className="kiseki-mono text-[10px] text-[#9CA3AF] mt-0.5">
                            {item.seasonYear || 'TBA'} · {item.episodes ? `${item.episodes} EP` : 'Ongoing'}
                            {item.averageScore ? ` · ${(item.averageScore / 10).toFixed(1)}` : ''}
                          </p>
                        </div>
                        <span className="kiseki-mono text-[10px] uppercase tracking-[0.12em] text-[#9CA3AF] shrink-0">
                          {existing ? 'Pinned' : 'Select'}
                        </span>
                      </button>
                    );
                  })
                ) : (
                  tmdbResults.map((item) => {
                    const thumb = buildTmdbImageUrl(item.poster_path, 'poster');
                    const year = parseTmdbYear(item.first_air_date);
                    const detectedKind = detectDramaKind(item);
                    const existing = existingByTmdbId.get(item.id);
                    const key = `tmdb-${item.id}`;
                    const showFallback = !thumb || brokenThumbs[key];

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelectedTmdb(item)}
                        className="w-full flex items-center gap-3.5 px-3 py-2.5 text-left hover:bg-white/[0.05] transition-colors cursor-pointer"
                      >
                        <div className="h-14 w-10 rounded-md overflow-hidden border border-white/[0.08] bg-[#14141A] shrink-0 flex items-center justify-center">
                          {showFallback ? (
                            <span className="kiseki-mono text-[9px] uppercase text-[#A78BFA]">
                              {item.name.slice(0, 2)}
                            </span>
                          ) : (
                            <img
                              src={thumb}
                              alt={item.name}
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setBrokenThumbs((prev) => ({ ...prev, [key]: true }))
                              }
                              className="h-full w-full object-cover"
                            />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-[13.5px] font-medium text-[#F4F4F5] truncate">
                              {item.name}
                            </span>
                            <span className="kiseki-mono text-[9px] uppercase text-[#9CA3AF] shrink-0">
                              {detectedKind}
                            </span>
                          </div>
                          {item.original_name && item.original_name !== item.name && (
                            <p className="text-[11px] text-[#9CA3AF] truncate mt-0.5">
                              {item.original_name}
                            </p>
                          )}
                          <p className="kiseki-mono text-[10px] text-[#9CA3AF] mt-0.5">
                            {year || 'TBA'}
                            {item.vote_average ? ` · ${item.vote_average.toFixed(1)}` : ''}
                          </p>
                        </div>
                        <span className="kiseki-mono text-[10px] uppercase tracking-[0.12em] text-[#9CA3AF] shrink-0">
                          {existing ? 'Pinned' : 'Select'}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            )}

            {/* Selected Preview + Mood & Frame picker */}
            {hasSelection && (
              <div
                className="flex flex-col gap-4 rounded-2xl border border-white/[0.1] bg-[#0B0B0F] p-4 relative overflow-hidden"
                style={{
                  backgroundImage: `radial-gradient(ellipse 90% 70% at 100% 0%, ${selectedAccent}22 0%, transparent 65%)`,
                }}
              >
                {tab === 'anilist' && selectedAniList && (
                  <div className="flex items-start gap-3.5">
                    <div className="h-24 w-16 rounded-lg overflow-hidden border border-white/[0.12] bg-[#14141A] shrink-0">
                      {selectedAniList.coverImage?.extraLarge || selectedAniList.coverImage?.large ? (
                        <img
                          src={
                            selectedAniList.coverImage.extraLarge ||
                            selectedAniList.coverImage.large ||
                            ''
                          }
                          alt={getPreferredAniListTitle(selectedAniList)}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : null}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="kiseki-mono text-[10px] uppercase tracking-[0.16em] text-[#9CA3AF]">
                        {selectedAniList.seasonYear || 'Anime'} ·{' '}
                        {selectedAniList.episodes ? `${selectedAniList.episodes} Episodes` : '12 EP est.'}
                      </p>
                      <h3 className="text-[17px] font-semibold text-[#F4F4F5] leading-tight mt-0.5 truncate">
                        {getPreferredAniListTitle(selectedAniList)}
                      </h3>
                      {selectedAniList.title.native && (
                        <p className="text-[12px] text-[#9CA3AF] mt-0.5 truncate">
                          {selectedAniList.title.native}
                        </p>
                      )}
                      {selectedAniList.genres && selectedAniList.genres.length > 0 && (
                        <p className="kiseki-mono text-[10px] text-[#9CA3AF] mt-2 truncate">
                          {selectedAniList.genres.slice(0, 3).join(' · ')}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedAniList(null)}
                      className="text-[11px] kiseki-mono uppercase tracking-[0.12em] text-[#9CA3AF] hover:text-[#F4F4F5] cursor-pointer shrink-0"
                    >
                      Change
                    </button>
                  </div>
                )}

                {tab === 'tmdb' && selectedTmdb && (
                  <div className="flex items-start gap-3.5">
                    <div className="h-24 w-16 rounded-lg overflow-hidden border border-white/[0.12] bg-[#14141A] shrink-0">
                      {buildTmdbImageUrl(selectedTmdb.poster_path, 'poster') ? (
                        <img
                          src={buildTmdbImageUrl(selectedTmdb.poster_path, 'poster')!}
                          alt={selectedTmdb.name}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : null}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="kiseki-mono text-[10px] uppercase tracking-[0.16em] text-[#9CA3AF]">
                        {detectDramaKind(selectedTmdb)} · {parseTmdbYear(selectedTmdb.first_air_date) || 'Series'}
                      </p>
                      <h3 className="text-[17px] font-semibold text-[#F4F4F5] leading-tight mt-0.5 truncate">
                        {selectedTmdb.name}
                      </h3>
                      {selectedTmdb.original_name && (
                        <p className="text-[12px] text-[#9CA3AF] mt-0.5 truncate">
                          {selectedTmdb.original_name}
                        </p>
                      )}
                      {selectedTmdb.overview && (
                        <p className="text-[11px] text-[#9CA3AF] mt-2 line-clamp-2">
                          {selectedTmdb.overview}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedTmdb(null)}
                      className="text-[11px] kiseki-mono uppercase tracking-[0.12em] text-[#9CA3AF] hover:text-[#F4F4F5] cursor-pointer shrink-0"
                    >
                      Change
                    </button>
                  </div>
                )}

                {!selectedExisting && (
                  <>
                    <div className="flex flex-col gap-2">
                      <span className="kiseki-mono text-[10px] uppercase tracking-[0.16em] text-[#9CA3AF]">
                        Mood Stamp
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {MOOD_STAMPS.map((m) => {
                          const active = mood === m.id;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => setMood(m.id)}
                              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-medium border transition-colors cursor-pointer ${
                                active
                                  ? 'bg-white/[0.12] border-white/[0.25] text-[#F4F4F5]'
                                  : 'bg-[#08080B] border-white/[0.08] text-[#9CA3AF] hover:text-[#F4F4F5]'
                              }`}
                            >
                              <span
                                className="h-1.5 w-1.5 rounded-full"
                                style={{ backgroundColor: m.accentHex }}
                                aria-hidden="true"
                              />
                              {m.shortLabel}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex flex-col gap-2">
                      <span className="kiseki-mono text-[10px] uppercase tracking-[0.16em] text-[#9CA3AF]">
                        Board Frame
                      </span>
                      <div className="grid grid-cols-3 gap-2">
                        {FORMATS.map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setFormat(f.id)}
                            className={`rounded-xl px-2 py-2 text-[11px] font-medium border transition-colors cursor-pointer ${
                              format === f.id
                                ? 'bg-white/[0.1] border-white/[0.22] text-[#F4F4F5]'
                                : 'bg-[#08080B] border-white/[0.07] text-[#9CA3AF] hover:text-[#F4F4F5]'
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-white/[0.08]">
              <button
                type="button"
                onClick={onClose}
                className="rounded-full px-4 py-2 text-[12px] font-medium text-[#9CA3AF] hover:text-[#F4F4F5] transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!hasSelection || isPinningTmdb}
                onClick={() => void handlePinSelected()}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#F4F4F5] hover:bg-white disabled:opacity-35 disabled:cursor-not-allowed text-[#08080A] px-5 py-2 text-[12px] font-semibold transition-colors cursor-pointer"
              >
                {isPinningTmdb ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} />
                    Loading...
                  </>
                ) : selectedExisting ? (
                  <>
                    <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2} />
                    Open in Archive
                  </>
                ) : (
                  <>
                    <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                    Pin to Board
                  </>
                )}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleCustomSubmit} className="flex flex-col gap-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <label htmlFor="pin-title" className="kiseki-mono text-[10px] uppercase tracking-[0.16em] text-[#9CA3AF]">
                  Title *
                </label>
                <input
                  id="pin-title"
                  type="text"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="e.g. Perfect Days"
                  className="w-full rounded-xl bg-[#0B0B0F] border border-white/[0.1] px-3.5 py-2.5 text-[14px] text-[#F4F4F5] placeholder:text-[#52525B] focus:outline-none focus:border-[#A78BFA]/60"
                />
                {error && <p className="text-[11px] text-rose-400">{error}</p>}
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="pin-orig" className="kiseki-mono text-[10px] uppercase tracking-[0.16em] text-[#9CA3AF]">
                  Original Script
                </label>
                <input
                  id="pin-orig"
                  type="text"
                  value={originalTitle}
                  onChange={(e) => setOriginalTitle(e.target.value)}
                  placeholder="日本語 / 한국어"
                  className="w-full rounded-xl bg-[#0B0B0F] border border-white/[0.1] px-3.5 py-2.5 text-[13px] text-[#F4F4F5] placeholder:text-[#52525B] focus:outline-none focus:border-[#A78BFA]/60"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="pin-kind" className="kiseki-mono text-[10px] uppercase tracking-[0.16em] text-[#9CA3AF]">
                  Category
                </label>
                <select
                  id="pin-kind"
                  value={kind}
                  onChange={(e) => setKind(e.target.value as MediaKind)}
                  className="w-full rounded-xl bg-[#0B0B0F] border border-white/[0.1] px-3.5 py-2.5 text-[13px] text-[#F4F4F5] focus:outline-none focus:border-[#A78BFA]/60"
                >
                  {KINDS.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="pin-watched" className="kiseki-mono text-[10px] uppercase tracking-[0.16em] text-[#9CA3AF]">
                  Episodes Watched
                </label>
                <input
                  id="pin-watched"
                  type="number"
                  min={0}
                  value={episodesWatched}
                  onChange={(e) => setEpisodesWatched(e.target.value)}
                  className="w-full rounded-xl bg-[#0B0B0F] border border-white/[0.1] px-3.5 py-2.5 text-[13px] kiseki-mono text-[#F4F4F5] focus:outline-none focus:border-[#A78BFA]/60"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="pin-total" className="kiseki-mono text-[10px] uppercase tracking-[0.16em] text-[#9CA3AF]">
                  Total Episodes
                </label>
                <input
                  id="pin-total"
                  type="number"
                  min={1}
                  value={totalEpisodes}
                  onChange={(e) => setTotalEpisodes(e.target.value)}
                  className="w-full rounded-xl bg-[#0B0B0F] border border-white/[0.1] px-3.5 py-2.5 text-[13px] kiseki-mono text-[#F4F4F5] focus:outline-none focus:border-[#A78BFA]/60"
                />
              </div>
            </div>

            {/* Mood Stamp Selector */}
            <div className="flex flex-col gap-2">
              <span className="kiseki-mono text-[10px] uppercase tracking-[0.16em] text-[#9CA3AF]">
                Mood Stamp
              </span>
              <div className="flex flex-wrap gap-1.5">
                {MOOD_STAMPS.map((m) => {
                  const active = mood === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMood(m.id)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-medium border transition-colors cursor-pointer ${
                        active
                          ? 'bg-white/[0.12] border-white/[0.25] text-[#F4F4F5]'
                          : 'bg-[#0B0B0F] border-white/[0.08] text-[#9CA3AF] hover:text-[#F4F4F5]'
                      }`}
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: m.accentHex }}
                        aria-hidden="true"
                      />
                      {m.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Card Format */}
            <div className="flex flex-col gap-2">
              <span className="kiseki-mono text-[10px] uppercase tracking-[0.16em] text-[#9CA3AF]">
                Board Frame
              </span>
              <div className="grid grid-cols-3 gap-2">
                {FORMATS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFormat(f.id)}
                    className={`rounded-xl px-2 py-2 text-[11px] font-medium border transition-colors cursor-pointer ${
                      format === f.id
                        ? 'bg-white/[0.1] border-white/[0.22] text-[#F4F4F5]'
                        : 'bg-[#0B0B0F] border-white/[0.07] text-[#9CA3AF] hover:text-[#F4F4F5]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="pin-quote" className="kiseki-mono text-[10px] uppercase tracking-[0.16em] text-[#9CA3AF]">
                Quote / Line
              </label>
              <textarea
                id="pin-quote"
                rows={2}
                value={quote}
                onChange={(e) => setQuote(e.target.value)}
                placeholder="Save a cinematic line or reflection..."
                className="w-full resize-none rounded-xl bg-[#0B0B0F] border border-white/[0.1] px-3.5 py-2.5 kiseki-serif italic text-[18px] text-[#F4F4F5] placeholder:text-[#52525B] focus:outline-none focus:border-[#A78BFA]/60"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="pin-img" className="kiseki-mono text-[10px] uppercase tracking-[0.16em] text-[#9CA3AF]">
                Optional Image URL
              </label>
              <input
                id="pin-img"
                type="url"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="Leave empty for a typographic cinema poster"
                className="w-full rounded-xl bg-[#0B0B0F] border border-white/[0.1] px-3.5 py-2.5 text-[12px] text-[#E4E4E7] placeholder:text-[#52525B] focus:outline-none focus:border-[#A78BFA]/60"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-white/[0.08]">
              <button
                type="button"
                onClick={onClose}
                className="rounded-full px-4 py-2 text-[12px] font-medium text-[#9CA3AF] hover:text-[#F4F4F5] transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#F4F4F5] hover:bg-white text-[#08080A] px-5 py-2 text-[12px] font-semibold transition-colors cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                Pin Entry
              </button>
            </div>
          </form>
        )}
      </motion.div>
    </div>
  );
}
