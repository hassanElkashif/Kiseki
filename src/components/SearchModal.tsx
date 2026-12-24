import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowUpRight, Loader2, Plus, Search, X } from 'lucide-react';
import { MOOD_MAP, MOOD_STAMPS } from '../data/seed';
import type { AniListMedia, MoodStampId, ShowEntry, TmdbTvResult } from '../types';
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
import { filterShows, formatEpisodeReadout, formatIndex } from '../utils/archive';
import { ArtworkFrame } from './ArtworkFrame';

interface SearchModalProps {
  shows: ShowEntry[];
  nextIndex: number;
  onClose: () => void;
  onSelectShow: (showId: string) => void;
  onCreateShow: (entry: ShowEntry) => void;
}

type SearchTab = 'archive' | 'anilist' | 'tmdb';

export function SearchModal({
  shows,
  nextIndex,
  onClose,
  onSelectShow,
  onCreateShow,
}: SearchModalProps) {
  const [tab, setTab] = useState<SearchTab>('archive');
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);

  // Remote search state
  const [anilistResults, setAnilistResults] = useState<AniListMedia[]>([]);
  const [tmdbResults, setTmdbResults] = useState<TmdbTvResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchFailed, setSearchFailed] = useState(false);
  const [searchErrorText, setSearchErrorText] = useState('');
  const [hasSearched, setHasSearched] = useState(false);
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [chosenMood, setChosenMood] = useState<MoodStampId>('melancholic-rain');
  const [isPinningTmdb, setIsPinningTmdb] = useState(false);
  const [brokenThumbs, setBrokenThumbs] = useState<Record<string, boolean>>({});

  const inputRef = useRef<HTMLInputElement>(null);

  const results = useMemo(() => filterShows(shows, 'all', query), [shows, query]);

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
    inputRef.current?.focus();
    setExpandedKey(null);
    setSearchFailed(false);
    setSearchErrorText('');
    setHasSearched(false);
  }, [tab]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  // Debounced live query for AniList or TMDB tab
  useEffect(() => {
    if (tab !== 'anilist' && tab !== 'tmdb') return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setAnilistResults([]);
      setTmdbResults([]);
      setIsSearching(false);
      setSearchFailed(false);
      setSearchErrorText('');
      setHasSearched(false);
      setExpandedKey(null);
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
  }, [query, tab]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (tab !== 'archive') return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIdx((prev) => (results.length === 0 ? 0 : (prev + 1) % results.length));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIdx((prev) =>
          results.length === 0 ? 0 : (prev - 1 + results.length) % results.length
        );
      } else if (e.key === 'Enter' && results[activeIdx]) {
        e.preventDefault();
        onSelectShow(results[activeIdx].id);
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, onSelectShow, results, activeIdx, tab]);

  const handlePinAniList = (item: AniListMedia) => {
    const entry = mapAniListToNewShow(item, chosenMood, nextIndex, 'poster');
    onCreateShow(entry);
    onClose();
  };

  const handlePinTmdb = async (item: TmdbTvResult) => {
    setIsPinningTmdb(true);
    const details = await fetchTmdbTvDetails(item.id);
    const entry = mapTmdbToNewShow(details || item, chosenMood, nextIndex, 'poster');
    setIsPinningTmdb(false);
    onCreateShow(entry);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4"
      role="dialog"
      aria-modal="true"
      aria-label="Quick archive, AniList, and TMDB search"
    >
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="absolute inset-0 bg-[#050507]/78 backdrop-blur-md"
      />

      <motion.div
        initial={{ opacity: 0, y: -10, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -8, scale: 0.985 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="kiseki-glass relative z-10 w-full max-w-[620px] rounded-[22px] overflow-hidden"
      >
        {/* Search Bar */}
        <div className="flex items-center gap-3 px-4 sm:px-5 py-3.5 border-b border-white/[0.08]">
          {isSearching && tab !== 'archive' ? (
            <Loader2 className="h-4 w-4 text-[#A78BFA]/85 animate-spin shrink-0" strokeWidth={1.5} />
          ) : (
            <Search className="h-4 w-4 text-[#A78BFA]/85 shrink-0" strokeWidth={1.5} />
          )}
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              tab === 'archive'
                ? 'Search titles, moods, quotes, or original scripts...'
                : tab === 'anilist'
                  ? 'Search live AniList anime catalog to pin...'
                  : 'Search live TMDB K-Drama / C-Drama / TV catalog...'
            }
            className="w-full bg-transparent text-[14px] text-[#F4F4F5] placeholder:text-[#71717A] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="h-7 w-7 rounded-full hover:bg-white/[0.08] flex items-center justify-center text-[#9CA3AF] hover:text-[#F4F4F5] cursor-pointer shrink-0"
          >
            <X className="h-3.5 w-3.5" strokeWidth={1.5} />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-2 border-b border-white/[0.06] bg-white/[0.015] overflow-x-auto no-scrollbar">
          <div role="tablist" aria-label="Search scope" className="inline-flex items-center gap-1 shrink-0">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'archive'}
              onClick={() => setTab('archive')}
              className={`rounded-full px-3 py-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'archive'
                  ? 'bg-white/[0.1] text-[#F4F4F5] border border-white/[0.16]'
                  : 'text-[#9CA3AF] hover:text-[#F4F4F5] border border-transparent'
              }`}
            >
              Your Archive
              <span className="kiseki-mono text-[10px] text-[#9CA3AF] ml-1.5">{shows.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'anilist'}
              onClick={() => setTab('anilist')}
              className={`rounded-full px-3 py-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'anilist'
                  ? 'bg-white/[0.1] text-[#F4F4F5] border border-white/[0.16]'
                  : 'text-[#9CA3AF] hover:text-[#F4F4F5] border border-transparent'
              }`}
            >
              Search AniList
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'tmdb'}
              onClick={() => setTab('tmdb')}
              className={`rounded-full px-3 py-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'tmdb'
                  ? 'bg-white/[0.1] text-[#F4F4F5] border border-white/[0.16]'
                  : 'text-[#9CA3AF] hover:text-[#F4F4F5] border border-transparent'
              }`}
            >
              Search TMDB
            </button>
          </div>
        </div>

        {/* Results */}
        <div className="max-h-[380px] overflow-y-auto p-2 divide-y divide-white/[0.04]">
          {tab === 'archive' ? (
            results.length === 0 ? (
              <div className="py-12 text-center px-4">
                <p className="kiseki-serif italic text-xl text-[#D4D4D8]">
                  No archive matches for “{query}”
                </p>
                {query.trim().length >= 2 && (
                  <div className="mt-3 flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setTab('anilist')}
                      className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.13] border border-white/[0.14] px-4 py-1.5 text-[12px] text-[#F4F4F5] cursor-pointer transition-colors"
                    >
                      Search AniList
                    </button>
                    <button
                      type="button"
                      onClick={() => setTab('tmdb')}
                      className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.13] border border-white/[0.14] px-4 py-1.5 text-[12px] text-[#F4F4F5] cursor-pointer transition-colors"
                    >
                      Search TMDB
                    </button>
                  </div>
                )}
              </div>
            ) : (
              results.map((show, idx) => {
                const selected = idx === activeIdx;
                const mood = MOOD_MAP[show.mood];
                const dotColor = show.accentColor || mood.accentHex;
                return (
                  <button
                    key={show.id}
                    type="button"
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={() => {
                      onSelectShow(show.id);
                      onClose();
                    }}
                    className={`w-full flex items-center gap-3.5 rounded-xl px-3 py-2.5 text-left transition-colors cursor-pointer ${
                      selected ? 'bg-white/[0.07]' : 'hover:bg-white/[0.04]'
                    }`}
                  >
                    <div className="h-11 w-9 rounded-md overflow-hidden border border-white/[0.08] shrink-0">
                      <ArtworkFrame show={show} compact className="h-full w-full" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="kiseki-mono text-[10px] text-[#9CA3AF]">
                          {formatIndex(show.index)}
                        </span>
                        <span className="text-[14px] font-medium text-[#F4F4F5] truncate">
                          {show.title}
                        </span>
                        <span
                          className="h-1.5 w-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: dotColor }}
                        />
                      </div>
                      <p className="kiseki-mono text-[10px] text-[#9CA3AF] truncate mt-0.5">
                        {show.originalTitle} · {mood.shortLabel} ·{' '}
                        {formatEpisodeReadout(show.episodesWatched, show.totalEpisodes)}
                      </p>
                    </div>
                    <ArrowUpRight className="h-3.5 w-3.5 text-[#9CA3AF] shrink-0" strokeWidth={1.5} />
                  </button>
                );
              })
            )
          ) : query.trim().length < 2 ? (
            <div className="py-12 text-center px-4">
              <p className="kiseki-serif italic text-xl text-[#D4D4D8]">
                {tab === 'anilist'
                  ? 'Type at least two characters to search AniList'
                  : 'Type at least two characters to search TMDB'}
              </p>
              <p className="kiseki-mono text-[10px] uppercase tracking-[0.16em] text-[#9CA3AF] mt-1.5">
                Pick a mood stamp to pin directly to your Board &amp; Watching list
              </p>
            </div>
          ) : isSearching && (tab === 'anilist' ? anilistResults : tmdbResults).length === 0 ? (
            <div className="py-12 flex items-center justify-center gap-2 text-[#9CA3AF] text-[12px]">
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.5} />
              <span>Searching {tab === 'anilist' ? 'AniList' : 'TMDB'}...</span>
            </div>
          ) : searchFailed ? (
            <div className="py-12 text-center px-4">
              <p className="kiseki-serif italic text-xl text-[#D4D4D8]">
                {tab === 'anilist'
                  ? 'AniList could not be reached'
                  : 'TMDB request could not complete'}
              </p>
              <p className="kiseki-mono text-[10px] uppercase tracking-[0.12em] text-[#9CA3AF] mt-1.5">
                {tab === 'anilist'
                  ? 'Check network connection or try again shortly'
                  : searchErrorText}
              </p>
            </div>
          ) : hasSearched && (tab === 'anilist' ? anilistResults : tmdbResults).length === 0 ? (
            <div className="py-12 text-center px-4">
              <p className="kiseki-serif italic text-xl text-[#D4D4D8]">
                No matches for “{query.trim()}”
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
              const isExpanded = expandedKey === key;
              const showFallback = !thumb || brokenThumbs[key];

              return (
                <div key={key} className="rounded-xl transition-colors">
                  <button
                    type="button"
                    onClick={() => {
                      if (existing) {
                        onSelectShow(existing.id);
                        onClose();
                        return;
                      }
                      setExpandedKey((prev) => (prev === key ? null : key));
                    }}
                    className={`w-full flex items-center gap-3.5 rounded-xl px-3 py-2.5 text-left transition-colors cursor-pointer ${
                      isExpanded ? 'bg-white/[0.06]' : 'hover:bg-white/[0.04]'
                    }`}
                  >
                    <div className="h-12 w-9 rounded-md overflow-hidden border border-white/[0.08] bg-[#14141A] shrink-0 flex items-center justify-center">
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
                        <span className="text-[14px] font-medium text-[#F4F4F5] truncate">
                          {displayTitle}
                        </span>
                        <span
                          className="h-1.5 w-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: accent }}
                        />
                      </div>
                      <p className="kiseki-mono text-[10px] text-[#9CA3AF] truncate mt-0.5">
                        {nativeTitle && nativeTitle !== displayTitle ? `${nativeTitle} · ` : ''}
                        {item.seasonYear || 'TBA'} · {item.episodes ? `${item.episodes} EP` : 'Ongoing'}
                        {item.averageScore ? ` · ${(item.averageScore / 10).toFixed(1)}` : ''}
                      </p>
                    </div>
                    {existing ? (
                      <span className="inline-flex items-center gap-1 kiseki-mono text-[10px] uppercase tracking-[0.12em] text-[#9CA3AF] shrink-0">
                        Open
                        <ArrowUpRight className="h-3 w-3" strokeWidth={1.5} />
                      </span>
                    ) : (
                      <span className="kiseki-mono text-[10px] uppercase tracking-[0.12em] text-[#A78BFA] shrink-0">
                        {isExpanded ? 'Close' : 'Pin'}
                      </span>
                    )}
                  </button>

                  {isExpanded && !existing && (
                    <div className="px-3 pb-3 pt-1 flex flex-col gap-2.5 bg-white/[0.03] rounded-b-xl border-t border-white/[0.05]">
                      <div className="flex flex-wrap gap-1.5">
                        {MOOD_STAMPS.map((m) => {
                          const active = chosenMood === m.id;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => setChosenMood(m.id)}
                              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-medium border transition-colors cursor-pointer ${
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
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => handlePinAniList(item)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#F4F4F5] hover:bg-white text-[#08080A] px-3.5 py-1.5 text-[11.5px] font-semibold cursor-pointer transition-colors"
                        >
                          <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                          Pin to Board
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          ) : (
            tmdbResults.map((item) => {
              const thumb = buildTmdbImageUrl(item.poster_path, 'poster');
              const year = parseTmdbYear(item.first_air_date);
              const detectedKind = detectDramaKind(item);
              const existing = existingByTmdbId.get(item.id);
              const key = `tmdb-${item.id}`;
              const isExpanded = expandedKey === key;
              const showFallback = !thumb || brokenThumbs[key];

              return (
                <div key={key} className="rounded-xl transition-colors">
                  <button
                    type="button"
                    onClick={() => {
                      if (existing) {
                        onSelectShow(existing.id);
                        onClose();
                        return;
                      }
                      setExpandedKey((prev) => (prev === key ? null : key));
                    }}
                    className={`w-full flex items-center gap-3.5 rounded-xl px-3 py-2.5 text-left transition-colors cursor-pointer ${
                      isExpanded ? 'bg-white/[0.06]' : 'hover:bg-white/[0.04]'
                    }`}
                  >
                    <div className="h-12 w-9 rounded-md overflow-hidden border border-white/[0.08] bg-[#14141A] shrink-0 flex items-center justify-center">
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
                        <span className="text-[14px] font-medium text-[#F4F4F5] truncate">
                          {item.name}
                        </span>
                        <span className="kiseki-mono text-[9px] uppercase text-[#9CA3AF] shrink-0">
                          {detectedKind}
                        </span>
                      </div>
                      <p className="kiseki-mono text-[10px] text-[#9CA3AF] truncate mt-0.5">
                        {item.original_name && item.original_name !== item.name
                          ? `${item.original_name} · `
                          : ''}
                        {year || 'TBA'}
                        {item.vote_average ? ` · ${item.vote_average.toFixed(1)}` : ''}
                      </p>
                    </div>
                    {existing ? (
                      <span className="inline-flex items-center gap-1 kiseki-mono text-[10px] uppercase tracking-[0.12em] text-[#9CA3AF] shrink-0">
                        Open
                        <ArrowUpRight className="h-3 w-3" strokeWidth={1.5} />
                      </span>
                    ) : (
                      <span className="kiseki-mono text-[10px] uppercase tracking-[0.12em] text-[#A78BFA] shrink-0">
                        {isExpanded ? 'Close' : 'Pin'}
                      </span>
                    )}
                  </button>

                  {isExpanded && !existing && (
                    <div className="px-3 pb-3 pt-1 flex flex-col gap-2.5 bg-white/[0.03] rounded-b-xl border-t border-white/[0.05]">
                      <div className="flex flex-wrap gap-1.5">
                        {MOOD_STAMPS.map((m) => {
                          const active = chosenMood === m.id;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => setChosenMood(m.id)}
                              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-medium border transition-colors cursor-pointer ${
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
                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={isPinningTmdb}
                          onClick={() => void handlePinTmdb(item)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#F4F4F5] hover:bg-white disabled:opacity-50 text-[#08080A] px-3.5 py-1.5 text-[11.5px] font-semibold cursor-pointer transition-colors"
                        >
                          {isPinningTmdb ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} />
                          ) : (
                            <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                          )}
                          Pin to Board
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="px-4 py-2.5 border-t border-white/[0.07] flex items-center justify-between kiseki-mono text-[10px] text-[#9CA3AF]">
          <span>
            {tab === 'archive' ? '↑↓ Navigate · Enter Open' : 'Click a title to choose mood & pin'}
          </span>
          <span>ESC Close</span>
        </div>
      </motion.div>
    </div>
  );
}
