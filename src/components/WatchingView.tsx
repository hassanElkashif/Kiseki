import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowUpRight, Database, Minus, Plus, Upload } from 'lucide-react';
import { MOOD_MAP } from '../data/seed';
import type { ShowEntry, WatchStatus } from '../types';
import { formatEpisodeReadout, formatIndex, getProgressPercent } from '../utils/archive';
import { ArtworkFrame } from './ArtworkFrame';

interface WatchingViewProps {
  shows: ShowEntry[];
  onStepEpisode: (showId: string, delta: number) => void;
  onSelectShow: (showId: string) => void;
  onOpenCsvImport: () => void;
  onOpenDataBackup: () => void;
  recentPulseId: string | null;
}

const EASE = [0.22, 1, 0.36, 1] as const;

const STATUS_TABS: { id: WatchStatus | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'watching', label: 'Watching' },
  { id: 'completed', label: 'Completed' },
  { id: 'planned', label: 'Backlog' },
  { id: 'paused', label: 'Paused' },
  { id: 'dropped', label: 'Dropped' },
];

export function WatchingView({
  shows,
  onStepEpisode,
  onSelectShow,
  onOpenCsvImport,
  onOpenDataBackup,
  recentPulseId,
}: WatchingViewProps) {
  const [statusFilter, setStatusFilter] = useState<WatchStatus | 'all'>('all');

  // Rank currently active shows by most recently updated first so the spotlight features your latest watch
  const activeShows = useMemo(
    () =>
      shows
        .filter((s) => s.status === 'watching')
        .sort(
          (a, b) =>
            b.lastUpdated.localeCompare(a.lastUpdated) ||
            b.episodesWatched - a.episodesWatched
        ),
    [shows]
  );

  const spotlightShow = activeShows[0] || null;
  const secondaryActive = activeShows.slice(1, 4);

  const listShows = useMemo(() => {
    const filtered =
      statusFilter === 'all' ? shows : shows.filter((s) => s.status === statusFilter);
    return [...filtered].sort((a, b) => {
      const order: Record<WatchStatus, number> = {
        watching: 0,
        planned: 1,
        paused: 2,
        completed: 3,
        dropped: 4,
      };
      return order[a.status] - order[b.status] || a.index - b.index;
    });
  }, [shows, statusFilter]);

  return (
    <section
      aria-label="Episode tracker"
      className="mx-auto w-full max-w-[1200px] px-4 sm:px-6 lg:px-8 pt-24 pb-24"
    >
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/[0.08] pb-6 mb-8">
        <div>
          <p className="kiseki-mono text-[10px] uppercase tracking-[0.24em] text-[#9CA3AF] mb-2">
            Active Rotation · 視聴中
          </p>
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-[-0.03em] text-[#F4F4F5]">
            Watching{' '}
            <span className="kiseki-serif italic font-normal text-[#A78BFA]/95 tracking-normal">
              log
            </span>
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenDataBackup}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-[#101014] hover:bg-[#17171D] border border-white/[0.1] px-4 py-2 text-[12px] font-medium text-[#E4E4E7] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#A78BFA]/70"
          >
            <Database className="h-3.5 w-3.5 text-[#A78BFA]/85" strokeWidth={1.5} />
            Data / Backup
          </button>

          <button
            type="button"
            onClick={onOpenCsvImport}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-[#101014] hover:bg-[#17171D] border border-white/[0.1] px-4 py-2 text-[12px] font-medium text-[#E4E4E7] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#A78BFA]/70"
          >
            <Upload className="h-3.5 w-3.5 text-[#A78BFA]/85" strokeWidth={1.5} />
            Import CSV (MDL / MAL)
          </button>
        </div>
      </div>

      {/* Cinematic Spotlight Banner + Compact Secondary Poster Tiles */}
      {spotlightShow && (
        <div className="mb-12">
          <div className="flex items-center justify-between mb-3">
            <span className="kiseki-mono text-[10px] uppercase tracking-[0.22em] text-[#9CA3AF]">
              Now Spotlighted · Most Recent
            </span>
            <span className="kiseki-mono text-[10px] uppercase tracking-[0.16em] text-[#9CA3AF]">
              {formatIndex(activeShows.length)} In Rotation
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* Hero Spotlight Banner */}
            {(() => {
              const pct = getProgressPercent(spotlightShow);
              const mood = MOOD_MAP[spotlightShow.mood];
              const accent = spotlightShow.accentColor || mood.accentHex;
              const isPulsing = recentPulseId === spotlightShow.id;

              return (
                <motion.div
                  layout
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, ease: EASE }}
                  className={`${
                    secondaryActive.length > 0 ? 'lg:col-span-8' : 'lg:col-span-12'
                  } group relative overflow-hidden rounded-[8px] border border-white/[0.09] bg-[#0E0E13] min-h-[300px] sm:min-h-[340px] flex flex-col justify-between p-6 sm:p-8 ${
                    isPulsing ? 'kiseki-complete-pulse' : ''
                  }`}
                >
                  {/* Edge-to-edge backdrop artwork */}
                  <ArtworkFrame
                    show={spotlightShow}
                    preferBanner
                    className="absolute inset-0 h-full w-full"
                    imageClassName="group-hover:scale-[1.03] transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  />

                  {/* Cinematic left-to-right + bottom-up dark gradient scrim */}
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background: `linear-gradient(96deg, rgba(8,8,10,0.94) 0%, rgba(8,8,10,0.74) 44%, rgba(8,8,10,0.22) 100%), linear-gradient(to top, rgba(8,8,10,0.92) 0%, transparent 55%), radial-gradient(ellipse 60% 50% at 88% 18%, ${accent}26 0%, transparent 65%)`,
                    }}
                    aria-hidden="true"
                  />

                  {/* Giant ghosted background title */}
                  <span
                    aria-hidden="true"
                    className="kiseki-serif italic text-[68px] sm:text-[104px] leading-none text-white/[0.05] whitespace-nowrap select-none pointer-events-none absolute -top-2 right-4 tracking-tight"
                  >
                    {spotlightShow.originalTitle}
                  </span>

                  {/* Top metadata */}
                  <div className="relative z-10 flex items-center gap-2.5 kiseki-mono text-[10px] uppercase tracking-[0.2em] text-[#D4D4D8]">
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: accent }}
                      aria-hidden="true"
                    />
                    <span>{formatIndex(spotlightShow.index)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{spotlightShow.kind}</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-[#9CA3AF]">Updated {spotlightShow.lastUpdated}</span>
                  </div>

                  {/* Bottom title, quote, progress, and instant +1 EP */}
                  <div className="relative z-10 flex flex-col gap-5 max-w-xl mt-12">
                    <div>
                      <button
                        type="button"
                        onClick={() => onSelectShow(spotlightShow.id)}
                        className="text-left group/title cursor-pointer"
                      >
                        <h2 className="text-3xl sm:text-[40px] font-semibold tracking-[-0.03em] leading-[1.04] text-[#F4F4F5] group-hover/title:text-[#A78BFA] transition-colors">
                          {spotlightShow.title}
                        </h2>
                      </button>
                      <p className="kiseki-serif italic text-[19px] sm:text-[21px] text-[#E4E4E7]/85 mt-2 line-clamp-2">
                        “{spotlightShow.quote}”
                      </p>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                      <div className="flex-1 min-w-[180px] flex flex-col gap-1.5">
                        <div className="flex items-center justify-between kiseki-mono text-[10px] uppercase tracking-[0.16em]">
                          <span className="text-[#F4F4F5]">
                            {formatEpisodeReadout(
                              spotlightShow.episodesWatched,
                              spotlightShow.totalEpisodes
                            )}
                          </span>
                          <span className="text-[#9CA3AF]">{pct}%</span>
                        </div>
                        <div className="h-[2px] w-full rounded-full bg-white/[0.12] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                            style={{ width: `${pct}%`, backgroundColor: accent }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onStepEpisode(spotlightShow.id, 1)}
                          aria-label={`Increment episode for ${spotlightShow.title}`}
                          className="inline-flex items-center gap-1.5 rounded-[5px] bg-[#F4F4F5] hover:bg-white text-[#08080A] px-4 py-2 text-[11px] kiseki-mono font-semibold uppercase tracking-[0.1em] transition-all cursor-pointer active:scale-95"
                        >
                          <Plus className="h-3.5 w-3.5" strokeWidth={2.2} />
                          1 EP
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectShow(spotlightShow.id)}
                          className="inline-flex items-center gap-1.5 rounded-[5px] bg-black/45 hover:bg-white/[0.14] backdrop-blur-md border border-white/[0.14] px-3.5 py-2 text-[11px] font-medium text-[#F4F4F5] transition-colors cursor-pointer"
                        >
                          Dossier
                          <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                        </button>
                      </div>
                    </div>
                  </div>
                </motion.div>
              );
            })()}

            {/* Smaller Clean Poster Tiles alongside the Spotlight */}
            {secondaryActive.length > 0 && (
              <div className="lg:col-span-4 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-3">
                {secondaryActive.map((show, idx) => {
                  const pct = getProgressPercent(show);
                  const mood = MOOD_MAP[show.mood];
                  const accent = show.accentColor || mood.accentHex;
                  const isPulsing = recentPulseId === show.id;

                  return (
                    <motion.div
                      key={show.id}
                      layout
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.4, delay: 0.05 * (idx + 1), ease: EASE }}
                      className={`group relative overflow-hidden rounded-[6px] border border-white/[0.08] bg-[#101014] flex items-stretch min-h-[104px] ${
                        isPulsing ? 'kiseki-complete-pulse' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectShow(show.id)}
                        aria-label={`Open ${show.title}`}
                        className="relative w-20 sm:w-22 shrink-0 overflow-hidden cursor-pointer"
                      >
                        <ArtworkFrame
                          show={show}
                          compact
                          className="h-full w-full"
                          imageClassName="group-hover:scale-[1.05] transition-transform duration-500"
                        />
                      </button>

                      <div className="flex-1 min-w-0 p-3.5 flex flex-col justify-between gap-2">
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => onSelectShow(show.id)}
                            className="text-[13.5px] font-semibold tracking-[-0.015em] text-[#F4F4F5] hover:text-[#A78BFA] transition-colors truncate block w-full text-left cursor-pointer"
                          >
                            {show.title}
                          </button>
                          <p className="kiseki-mono text-[10px] uppercase tracking-[0.14em] text-[#9CA3AF] mt-0.5">
                            {formatEpisodeReadout(show.episodesWatched, show.totalEpisodes)}
                          </p>
                        </div>

                        <div className="flex items-center gap-2.5">
                          <div className="flex-1 h-[2px] rounded-full bg-white/[0.08] overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-300"
                              style={{ width: `${pct}%`, backgroundColor: accent }}
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => onStepEpisode(show.id, 1)}
                            aria-label={`Increment episode for ${show.title}`}
                            className="kiseki-mono text-[9.5px] uppercase tracking-[0.08em] px-2 py-1 rounded-[4px] bg-white/[0.07] hover:bg-[#A78BFA]/25 text-[#F4F4F5] border border-white/[0.08] transition-colors shrink-0 cursor-pointer active:scale-95"
                          >
                            +1
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Status Filter Tabs */}
      <div className="flex items-center justify-between gap-4 mb-4">
        <div
          role="group"
          aria-label="Filter tracker status"
          className="flex items-center gap-1 rounded-full bg-[#101014] border border-white/[0.07] p-1 overflow-x-auto"
        >
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1 text-[12px] font-medium rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white/[0.1] text-[#F4F4F5]'
                    : 'text-[#9CA3AF] hover:text-[#F4F4F5]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <span className="kiseki-mono text-[10px] uppercase tracking-[0.18em] text-[#9CA3AF] whitespace-nowrap shrink-0">
          {formatIndex(listShows.length)} Shown
        </span>
      </div>

      {/* Razor-clean Editorial List View */}
      <div className="kiseki-bento rounded-[8px] overflow-hidden divide-y divide-white/[0.06]">
        {listShows.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <p className="kiseki-serif italic text-2xl text-[#A1A1AA]">
              No titles under this status yet.
            </p>
          </div>
        ) : (
          listShows.map((show) => {
            const pct = getProgressPercent(show);
            const mood = MOOD_MAP[show.mood];
            const accent = show.accentColor || mood.accentHex;
            const isPulsing = recentPulseId === show.id;
            const isComplete = show.status === 'completed';

            return (
              <div
                key={show.id}
                className={`px-4 sm:px-6 py-4 flex flex-col md:flex-row md:items-center gap-4 hover:bg-white/[0.02] transition-colors ${
                  isPulsing ? 'kiseki-complete-pulse bg-[#A78BFA]/[0.05]' : ''
                }`}
              >
                <div className="flex items-center gap-3.5 flex-1 min-w-0">
                  <span className="kiseki-mono text-[11px] text-[#9CA3AF] w-6 shrink-0">
                    {formatIndex(show.index)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectShow(show.id)}
                    aria-label={`View ${show.title} dossier`}
                    className="h-13 w-9 rounded-[3px] overflow-hidden shrink-0 border border-white/[0.08] cursor-pointer"
                  >
                    <ArtworkFrame show={show} compact className="h-full w-full" />
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <button
                        type="button"
                        onClick={() => onSelectShow(show.id)}
                        className="text-[15px] font-medium tracking-[-0.015em] text-[#F4F4F5] hover:text-[#A78BFA] transition-colors truncate cursor-pointer text-left"
                      >
                        {show.title}
                      </button>
                      <span
                        className="h-1.5 w-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: accent }}
                        title={mood.label}
                      />
                    </div>
                    <div className="flex items-center gap-2 mt-0.5 kiseki-mono text-[10px] uppercase tracking-[0.12em] text-[#9CA3AF] truncate">
                      <span>{show.originalTitle}</span>
                      <span aria-hidden="true">·</span>
                      <span>{show.kind}</span>
                      <span aria-hidden="true" className="hidden sm:inline">
                        ·
                      </span>
                      <span className="hidden sm:inline">{show.year}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-4 md:w-[270px] shrink-0">
                  <div className="flex-1 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between kiseki-mono text-[10px] uppercase tracking-[0.14em]">
                      <span className={isComplete ? 'text-[#A78BFA]' : 'text-[#E4E4E7]'}>
                        {formatEpisodeReadout(show.episodesWatched, show.totalEpisodes)}
                      </span>
                      <span className="text-[#9CA3AF]">{pct}%</span>
                    </div>
                    <div className="h-[2px] w-full rounded-full bg-white/[0.08] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: isComplete ? '#A78BFA' : accent,
                        }}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={show.episodesWatched <= 0}
                    onClick={() => onStepEpisode(show.id, -1)}
                    aria-label={`Decrease episode for ${show.title}`}
                    className="h-8 w-8 rounded-[4px] border border-white/[0.08] bg-white/[0.02] hover:bg-white/[0.08] disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center text-[#D4D4D8] transition-all cursor-pointer active:scale-90"
                  >
                    <Minus className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </button>
                  <button
                    type="button"
                    disabled={isComplete}
                    onClick={() => onStepEpisode(show.id, 1)}
                    aria-label={`Increase episode for ${show.title}`}
                    className="h-8 w-8 rounded-[4px] border border-white/[0.1] bg-white/[0.07] hover:bg-[#A78BFA]/25 disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center text-[#F4F4F5] transition-all cursor-pointer active:scale-90"
                  >
                    <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectShow(show.id)}
                    aria-label={`Open full details for ${show.title}`}
                    className="h-8 w-8 rounded-[4px] hover:bg-white/[0.06] flex items-center justify-center text-[#9CA3AF] hover:text-[#F4F4F5] transition-colors cursor-pointer"
                  >
                    <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
