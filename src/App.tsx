import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { MOOD_MAP, MOOD_STAMPS } from './data/seed';
import type {
  AppState,
  CsvPreviewRow,
  MoodStampId,
  ShowEntry,
  ViewMode,
} from './types';
import { stepEpisode } from './utils/archive';
import {
  hydrateSeedAnimeFromAniList,
  mapAniListToShowUpdate,
  mergeAniListCollectionIntoShows,
  type AniListCollectionEntry,
} from './utils/anilist';
import { hydrateSeedDramasFromTMDB, mapTmdbToShowUpdate } from './utils/tmdb';
import { loadArchiveState, saveArchiveState } from './utils/storage';
import { BoardView } from './components/BoardView';
import { CsvImportModal } from './components/CsvImportModal';
import { DataBackupModal } from './components/DataBackupModal';
import { GachaModal } from './components/GachaModal';
import { PinModal } from './components/PinModal';
import { SearchModal } from './components/SearchModal';
import { ShowDetailModal } from './components/ShowDetailModal';
import { SoulView } from './components/SoulView';
import { TopDock } from './components/TopDock';
import { WatchingView } from './components/WatchingView';

export default function App() {
  const [state, setState] = useState<AppState>(() => loadArchiveState());
  const [activeView, setActiveView] = useState<ViewMode>('board');
  const [activeMood, setActiveMood] = useState<MoodStampId | 'all'>('all');
  const [hoveredMoodHex, setHoveredMoodHex] = useState<string | null>(null);

  const [selectedShowId, setSelectedShowId] = useState<string | null>(null);
  const [isPinOpen, setIsPinOpen] = useState(false);
  const [isCsvOpen, setIsCsvOpen] = useState(false);
  const [isBackupOpen, setIsBackupOpen] = useState(false);
  const [isGachaOpen, setIsGachaOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);

  const [recentPulseId, setRecentPulseId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    saveArchiveState(state);
  }, [state]);

  // Hydrate pre-populated Anime (AniList) & K/C-Drama (TMDB) entries on startup
  useEffect(() => {
    const controller = new AbortController();
    void hydrateSeedAnimeFromAniList(
      state.shows,
      (showId, media) => {
        setState((prev) => ({
          ...prev,
          shows: prev.shows.map((s) =>
            s.id === showId ? mapAniListToShowUpdate(s, media) : s
          ),
        }));
      },
      controller.signal
    );
    void hydrateSeedDramasFromTMDB(
      state.shows,
      (showId, details) => {
        setState((prev) => ({
          ...prev,
          shows: prev.shows.map((s) =>
            s.id === showId ? mapTmdbToShowUpdate(s, details) : s
          ),
        }));
      },
      controller.signal
    );
    return () => controller.abort();
    // Run once on initial mount so cache/live sync doesn't loop on state changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Global Cmd+K / Ctrl+K quick search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const flashToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 2400);
  }, []);

  const handleStepEpisode = useCallback(
    (showId: string, delta: number) => {
      let completedTitle: string | null = null;
      const todayIso = new Date().toISOString().slice(0, 10);

      setState((prev) => {
        let incrementedStreak = prev.streakDays;
        let nextLogDate = prev.lastLogDate;

        const nextShows = prev.shows.map((show) => {
          if (show.id !== showId) return show;
          const res = stepEpisode(show, delta, todayIso);
          if (res.justCompleted) {
            completedTitle = show.title;
          }
          if (delta > 0 && res.show.episodesWatched > show.episodesWatched && prev.lastLogDate !== todayIso) {
            incrementedStreak += 1;
            nextLogDate = todayIso;
          }
          return res.show;
        });

        return {
          ...prev,
          shows: nextShows,
          streakDays: incrementedStreak,
          lastLogDate: nextLogDate,
        };
      });

      if (completedTitle) {
        setRecentPulseId(showId);
        flashToast(`Completed · ${completedTitle}`);
        window.setTimeout(() => {
          setRecentPulseId((curr) => (curr === showId ? null : curr));
        }, 1250);
      }
    },
    [flashToast]
  );

  const handleCycleMood = useCallback((showId: string) => {
    setState((prev) => ({
      ...prev,
      shows: prev.shows.map((show) => {
        if (show.id !== showId) return show;
        const currIdx = MOOD_STAMPS.findIndex((m) => m.id === show.mood);
        const nextMood = MOOD_STAMPS[(currIdx + 1) % MOOD_STAMPS.length].id;
        return { ...show, mood: nextMood };
      }),
    }));
  }, []);

  const handleUpdateMood = useCallback((showId: string, mood: MoodStampId) => {
    setState((prev) => ({
      ...prev,
      shows: prev.shows.map((show) => (show.id === showId ? { ...show, mood } : show)),
    }));
  }, []);

  const handleUpdateReflection = useCallback(
    (showId: string, quote: string, reflection: string) => {
      setState((prev) => ({
        ...prev,
        shows: prev.shows.map((show) =>
          show.id === showId ? { ...show, quote, reflection } : show
        ),
      }));
    },
    []
  );

  const handleCreateShow = useCallback(
    (entry: ShowEntry) => {
      let alreadyExists = false;
      setState((prev) => {
        if (
          (entry.anilistId && prev.shows.some((s) => s.anilistId === entry.anilistId)) ||
          (entry.tmdbId && prev.shows.some((s) => s.tmdbId === entry.tmdbId))
        ) {
          alreadyExists = true;
          return prev;
        }
        return {
          ...prev,
          shows: [entry, ...prev.shows].map((s, idx) => ({ ...s, index: idx + 1 })),
        };
      });
      if (alreadyExists) {
        flashToast(`Already in archive · ${entry.title}`);
      } else {
        flashToast(`Pinned · ${entry.title}`);
        setActiveView('board');
      }
    },
    [flashToast]
  );

  const handleImportCsvRows = useCallback(
    (rows: CsvPreviewRow[]) => {
      if (rows.length === 0) return;
      const todayIso = new Date().toISOString().slice(0, 10);

      setState((prev) => {
        const existingTitles = new Set(prev.shows.map((s) => s.title.toLowerCase()));
        const additions: ShowEntry[] = rows
          .filter((r) => !existingTitles.has(r.title.toLowerCase()))
          .map((row, idx) => ({
            id: `import-${row.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}-${idx}`,
            index: prev.shows.length + idx + 1,
            title: row.title,
            originalTitle: row.originalTitle,
            year: row.year,
            kind: row.kind,
            studio: 'Imported CSV',
            episodesWatched: row.episodesWatched,
            totalEpisodes: row.totalEpisodes,
            minutesPerEpisode: row.kind === 'K-Drama' || row.kind === 'C-Drama' ? 60 : 24,
            status: row.status,
            mood: row.mood,
            format: idx % 3 === 0 ? 'cluster' : 'poster',
            artKey: 'custom',
            quote: `Imported from watchlist — ${row.year}.`,
            reflection: 'Added via MDL / MAL CSV import.',
            traits: [MOOD_MAP[row.mood].shortLabel, row.kind],
            streaming: ['Archive Import'],
            cast: [{ name: 'Archive', role: 'Lead', initials: row.title.slice(0, 2).toUpperCase() }],
            rating: row.rating,
            lastUpdated: todayIso,
            isPinnedByUser: true,
          }));

        return {
          ...prev,
          shows: [...prev.shows, ...additions].map((s, idx) => ({ ...s, index: idx + 1 })),
        };
      });

      flashToast(`Imported ${rows.length} entries into archive`);
    },
    [flashToast]
  );

  const handleApplyBackupState = useCallback(
    (nextState: AppState, message: string) => {
      setState(nextState);
      saveArchiveState(nextState);
      setSelectedShowId(null);
      flashToast(message);
    },
    [flashToast]
  );

  const handleImportAniListEntries = useCallback(
    (entries: AniListCollectionEntry[], userName: string) => {
      const todayIso = new Date().toISOString().slice(0, 10);
      const result = mergeAniListCollectionIntoShows(state.shows, entries, todayIso);
      const nextState: AppState = {
        ...state,
        shows: result.shows,
      };
      setState(nextState);
      saveArchiveState(nextState);
      flashToast(
        `AniList (@${userName}) · +${result.added} new, ${result.updated} updated`
      );
      return {
        added: result.added,
        updated: result.updated,
        skipped: result.skipped,
        sampleTitles: result.sampleTitles,
      };
    },
    [flashToast, state]
  );

  const handleDeleteShow = useCallback(
    (showId: string) => {
      setState((prev) => {
        const remaining = prev.shows
          .filter((s) => s.id !== showId)
          .map((s, idx) => ({ ...s, index: idx + 1 }));
        return {
          ...prev,
          shows: remaining,
          favoriteHeroId:
            prev.favoriteHeroId === showId
              ? remaining[0]?.id || ''
              : prev.favoriteHeroId,
          pinnedQuoteShowId:
            prev.pinnedQuoteShowId === showId
              ? remaining[0]?.id || ''
              : prev.pinnedQuoteShowId,
        };
      });
      setSelectedShowId(null);
      flashToast('Removed from archive');
    },
    [flashToast]
  );

  const selectedShow = useMemo(
    () => state.shows.find((s) => s.id === selectedShowId) || null,
    [state.shows, selectedShowId]
  );

  // Subtle ambient background tint reacting to selected/hovered show's AniList cover color or active mood
  const ambientGlowColor = useMemo(() => {
    if (selectedShow) return selectedShow.accentColor || MOOD_MAP[selectedShow.mood].accentHex;
    if (hoveredMoodHex) return hoveredMoodHex;
    if (activeMood !== 'all') return MOOD_MAP[activeMood].accentHex;
    return '#A78BFA';
  }, [selectedShow, hoveredMoodHex, activeMood]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-screen bg-[#08080A] text-[#F4F4F5] overflow-x-clip">
        {/* Subtle 2% analog film-grain overlay */}
        <div className="kiseki-grain" aria-hidden="true" />

        {/* Full-viewport ultra-soft ambient atmospheric wash shifting smoothly on hover / mood filter */}
        <div
          className="fixed inset-0 pointer-events-none overflow-hidden z-0"
          aria-hidden="true"
        >
          <div
            className="absolute -top-40 left-1/2 -translate-x-1/2 h-[78vh] w-[92vw] max-w-[1600px] rounded-full blur-[160px] transition-colors duration-1000 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              backgroundColor: ambientGlowColor,
              opacity: hoveredMoodHex || activeMood !== 'all' || selectedShow ? 0.16 : 0.085,
              transitionProperty: 'background-color, opacity',
            }}
          />
          <div
            className="absolute top-[38vh] -right-48 h-[64vh] w-[54vw] rounded-full blur-[170px] transition-colors duration-1000 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              backgroundColor: ambientGlowColor,
              opacity: hoveredMoodHex || activeMood !== 'all' || selectedShow ? 0.11 : 0.05,
              transitionProperty: 'background-color, opacity',
            }}
          />
          <div
            className="absolute -bottom-48 -left-32 h-[58vh] w-[50vw] rounded-full blur-[160px] transition-colors duration-1000 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              backgroundColor: ambientGlowColor,
              opacity: hoveredMoodHex || activeMood !== 'all' ? 0.09 : 0.04,
              transitionProperty: 'background-color, opacity',
            }}
          />
        </div>

        {/* Floating Frosted Top Pill Dock */}
        <TopDock
          activeView={activeView}
          onChangeView={setActiveView}
          onOpenGacha={() => setIsGachaOpen(true)}
          onOpenPin={() => setIsPinOpen(true)}
          onOpenSearch={() => setIsSearchOpen(true)}
        />

        {/* Main Workspace Views */}
        <main className="relative z-10 min-h-[calc(100vh-80px)]">
          <AnimatePresence mode="wait">
            {activeView === 'board' && (
              <motion.div
                key="view-board"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              >
                <BoardView
                  shows={state.shows}
                  activeMood={activeMood}
                  onChangeMood={setActiveMood}
                  onSelectShow={setSelectedShowId}
                  onStepEpisode={handleStepEpisode}
                  onCycleMood={handleCycleMood}
                  onOpenPin={() => setIsPinOpen(true)}
                  onHoverShowMood={setHoveredMoodHex}
                  recentPulseId={recentPulseId}
                />
              </motion.div>
            )}

            {activeView === 'watching' && (
              <motion.div
                key="view-watching"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              >
                <WatchingView
                  shows={state.shows}
                  onStepEpisode={handleStepEpisode}
                  onSelectShow={setSelectedShowId}
                  onOpenCsvImport={() => setIsCsvOpen(true)}
                  onOpenDataBackup={() => setIsBackupOpen(true)}
                  recentPulseId={recentPulseId}
                />
              </motion.div>
            )}

            {activeView === 'soul' && (
              <motion.div
                key="view-soul"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              >
                <SoulView
                  shows={state.shows}
                  favoriteHeroId={state.favoriteHeroId}
                  pinnedQuoteShowId={state.pinnedQuoteShowId}
                  streakDays={state.streakDays}
                  onSelectShow={setSelectedShowId}
                  onOpenBoard={() => setActiveView('board')}
                  onOpenGacha={() => setIsGachaOpen(true)}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </main>

        {/* Quiet Editorial Footer */}
        <footer className="relative z-10 border-t border-white/[0.06] py-6 px-4 sm:px-8">
          <div className="mx-auto max-w-[1220px] flex flex-col sm:flex-row items-center justify-between gap-2 kiseki-mono text-[10px] uppercase tracking-[0.18em] text-[#9CA3AF]/75">
            <span>Kiseki · 軌跡 Personal Cinema Archive</span>
            <span>Stored locally in browser</span>
          </div>
        </footer>

        {/* Ephemeral Frosted Toast */}
        <AnimatePresence>
          {toastMessage && (
            <motion.div
              role="status"
              aria-live="polite"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 kiseki-glass rounded-full px-4 py-2 text-[12px] text-[#F4F4F5] flex items-center gap-2 whitespace-nowrap"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[#A78BFA]" aria-hidden="true" />
              <span>{toastMessage}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Modals & Drawers */}
        <AnimatePresence>
          {selectedShow && (
            <ShowDetailModal
              key={`detail-${selectedShow.id}`}
              show={selectedShow}
              isFavoriteHero={state.favoriteHeroId === selectedShow.id}
              isPinnedQuote={state.pinnedQuoteShowId === selectedShow.id}
              recentPulseId={recentPulseId}
              onClose={() => setSelectedShowId(null)}
              onStepEpisode={handleStepEpisode}
              onUpdateMood={handleUpdateMood}
              onUpdateReflection={handleUpdateReflection}
              onSetFavoriteHero={(id) => {
                setState((prev) => ({ ...prev, favoriteHeroId: id }));
                flashToast('Updated #1 All-Time Hero');
              }}
              onPinQuote={(id) => {
                setState((prev) => ({ ...prev, pinnedQuoteShowId: id }));
                flashToast('Pinned quote to Soul bento');
              }}
              onDeleteShow={handleDeleteShow}
            />
          )}

          {isPinOpen && (
            <PinModal
              key="pin-modal"
              shows={state.shows}
              nextIndex={state.shows.length + 1}
              onClose={() => setIsPinOpen(false)}
              onCreateShow={handleCreateShow}
              onSelectShow={setSelectedShowId}
            />
          )}

          {isCsvOpen && (
            <CsvImportModal
              key="csv-modal"
              onClose={() => setIsCsvOpen(false)}
              onImportRows={handleImportCsvRows}
            />
          )}

          {isBackupOpen && (
            <DataBackupModal
              key="data-backup-modal"
              currentState={state}
              onClose={() => setIsBackupOpen(false)}
              onApplyBackupState={handleApplyBackupState}
              onImportAniListEntries={handleImportAniListEntries}
              onFlashError={flashToast}
            />
          )}

          {isGachaOpen && (
            <GachaModal
              key="gacha-modal"
              shows={state.shows}
              onClose={() => setIsGachaOpen(false)}
              onSelectShow={setSelectedShowId}
              onStartWatching={(id) => {
                handleStepEpisode(id, 1);
                setActiveView('watching');
              }}
            />
          )}

          {isSearchOpen && (
            <SearchModal
              key="search-modal"
              shows={state.shows}
              nextIndex={state.shows.length + 1}
              onClose={() => setIsSearchOpen(false)}
              onSelectShow={setSelectedShowId}
              onCreateShow={handleCreateShow}
            />
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
