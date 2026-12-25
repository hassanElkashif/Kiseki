import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { CalendarPlus, Clock, Play, Plus, Radio } from 'lucide-react';
import { MOOD_MAP } from '../data/seed';
import type { RadarAiringRecord, RadarBucket, RadarFilter, ShowEntry } from '../types';
import { formatIndex } from '../utils/archive';
import { classifyRadarItems, type ClassifiedRadarItem } from '../utils/radar';
import { ArtworkFrame } from './ArtworkFrame';

interface RadarViewProps {
  shows: ShowEntry[];
  radarRecords: Record<string, RadarAiringRecord>;
  lastUpdatedAt: number | null;
  isRefreshing: boolean;
  onStepEpisode: (showId: string, delta: number) => void;
  onSelectShow: (showId: string) => void;
  onWatchNow: (show: ShowEntry) => void;
  onExportIcs: () => void;
  recentPulseId: string | null;
}

const EASE = [0.22, 1, 0.36, 1] as const;

const FILTER_PILLS: { id: RadarFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'anime', label: 'Anime' },
  { id: 'dramas', label: 'Dramas' },
  { id: 'behind', label: 'Behind Only' },
];

const BUCKET_META: { id: RadarBucket; title: string; jp: string; emptyHint: string }[] = [
  {
    id: 'behind',
    title: 'Recently Aired (Unwatched)',
    jp: '未視聴',
    emptyHint: 'You are caught up on every aired episode.',
  },
  {
    id: 'today',
    title: 'Airing Today',
    jp: '本日放送',
    emptyHint: 'Nothing scheduled to drop today.',
  },
  {
    id: 'week',
    title: 'Next 7 Days',
    jp: '今週の予定',
    emptyHint: 'No upcoming episodes in the next week.',
  },
  {
    id: 'upcoming',
    title: 'Later / Upcoming',
    jp: '今後の放送',
    emptyHint: 'No distant premieres tracked right now.',
  },
];

function formatRelativeCacheTime(timestamp: number | null): string {
  if (!timestamp) return 'Not synced yet';
  const mins = Math.floor((Date.now() - timestamp) / (1000 * 60));
  if (mins < 1) return 'Synced just now';
  if (mins < 60) return `Synced ${mins}m ago`;
  const hours = Math.floor(mins / 60);
  return `Synced ${hours}h ago`;
}

export function RadarView({
  shows,
  radarRecords,
  lastUpdatedAt,
  isRefreshing,
  onStepEpisode,
  onSelectShow,
  onWatchNow,
  onExportIcs,
  recentPulseId,
}: RadarViewProps) {
  const [filter, setFilter] = useState<RadarFilter>('all');

  const grouped = useMemo(
    () => classifyRadarItems(shows, radarRecords, Date.now(), filter),
    [shows, radarRecords, filter]
  );

  const totalShown =
    grouped.behind.length +
    grouped.today.length +
    grouped.week.length +
    grouped.upcoming.length;

  const eligibleCount = useMemo(
    () => shows.filter((s) => s.status === 'watching' || s.status === 'planned').length,
    [shows]
  );

  const nonEmptyBuckets = BUCKET_META.filter((b) => grouped[b.id].length > 0);

  return (
    <section
      aria-label="Airing Radar"
      className="mx-auto w-full max-w-[1200px] px-4 sm:px-6 lg:px-8 pt-24 pb-24"
    >
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/[0.08] pb-6 mb-8">
        <div>
          <p className="kiseki-mono text-[10px] uppercase tracking-[0.24em] text-[#9CA3AF] mb-2">
            Release Calendar · 放送予定
          </p>
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-[-0.03em] text-[#F4F4F5]">
            Airing{' '}
            <span className="kiseki-serif italic font-normal text-[#A78BFA]/95 tracking-normal">
              Radar
            </span>
          </h1>
          <p className="text-[13px] text-[#9CA3AF] mt-2 max-w-[54ch]">
            Unified schedule across AniList anime and TMDB dramas for your watching and backlog
            titles.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isRefreshing ? 'bg-[#A78BFA] animate-pulse' : 'bg-[#A78BFA]/70'
              }`}
              aria-hidden="true"
            />
            <span
              role="status"
              aria-live="polite"
              className="kiseki-mono text-[10px] uppercase tracking-[0.14em] text-[#9CA3AF] whitespace-nowrap"
            >
              {isRefreshing ? 'Syncing…' : formatRelativeCacheTime(lastUpdatedAt)}
            </span>
          </div>

          <button
            type="button"
            onClick={onExportIcs}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.12] hover:border-[#A78BFA]/45 bg-white/[0.04] hover:bg-white/[0.08] px-3 py-1.5 kiseki-mono text-[10px] uppercase tracking-[0.12em] text-[#D4D4D8] hover:text-[#F4F4F5] transition-colors cursor-pointer whitespace-nowrap"
          >
            <CalendarPlus className="h-3.5 w-3.5 text-[#A78BFA]" strokeWidth={1.6} />
            Export .ics Calendar
          </button>
        </div>
      </div>

      {/* Filter Pills + Status Count */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-10">
        <div
          role="group"
          aria-label="Filter airing radar"
          className="flex items-center gap-1 rounded-full bg-[#101014] border border-white/[0.07] p-1 overflow-x-auto"
        >
          {FILTER_PILLS.map((pill) => {
            const active = filter === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(pill.id)}
                className={`px-3.5 py-1 text-[12px] font-medium rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white/[0.1] text-[#F4F4F5]'
                    : 'text-[#9CA3AF] hover:text-[#F4F4F5]'
                }`}
              >
                {pill.label}
              </button>
            );
          })}
        </div>

        <span className="kiseki-mono text-[10px] uppercase tracking-[0.18em] text-[#9CA3AF] whitespace-nowrap shrink-0">
          {formatIndex(totalShown)} Tracked · {formatIndex(eligibleCount)} Active/Backlog
        </span>
      </div>

      {/* Empty State / Loading */}
      {isRefreshing && totalShown === 0 ? (
        <div className="kiseki-bento rounded-[10px] px-6 py-16 text-center flex flex-col items-center gap-3">
          <Radio className="h-6 w-6 text-[#A78BFA] animate-pulse" strokeWidth={1.5} />
          <p className="kiseki-serif italic text-2xl text-[#E4E4E7]">
            Scanning AniList &amp; TMDB air schedules…
          </p>
          <p className="kiseki-mono text-[10px] uppercase tracking-[0.16em] text-[#9CA3AF]">
            Cached locally for 6 hours
          </p>
        </div>
      ) : nonEmptyBuckets.length === 0 ? (
        <div className="kiseki-bento rounded-[10px] px-6 py-16 text-center flex flex-col items-center gap-3">
          <Clock className="h-6 w-6 text-[#71717A]" strokeWidth={1.5} />
          <p className="kiseki-serif italic text-2xl text-[#E4E4E7]">
            {filter === 'behind'
              ? 'All caught up — zero unwatched episodes waiting.'
              : 'No upcoming broadcast dates found for these titles.'}
          </p>
          <p className="text-[12.5px] text-[#9CA3AF] max-w-[46ch]">
            Finished catalog shows won’t appear here. Pin currently airing Anime or K-Dramas to
            track live episode countdowns.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-12">
          {nonEmptyBuckets.map((bucketMeta) => {
            const items = grouped[bucketMeta.id];
            return (
              <div key={bucketMeta.id}>
                <div className="flex items-baseline justify-between gap-3 mb-4">
                  <div className="flex items-baseline gap-3">
                    <h2 className="text-[19px] font-semibold tracking-[-0.02em] text-[#F4F4F5]">
                      {bucketMeta.title}
                    </h2>
                    <span className="kiseki-mono text-[10px] uppercase tracking-[0.18em] text-[#9CA3AF]">
                      {bucketMeta.jp}
                    </span>
                  </div>
                  <span className="kiseki-mono text-[10px] uppercase tracking-[0.16em] text-[#9CA3AF]">
                    {formatIndex(items.length)}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {items.map((item, idx) => (
                    <RadarCard
                      key={`${bucketMeta.id}-${item.show.id}`}
                      item={item}
                      index={idx}
                      isPulsing={recentPulseId === item.show.id}
                      onStepEpisode={onStepEpisode}
                      onSelectShow={onSelectShow}
                      onWatchNow={onWatchNow}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

interface RadarCardProps {
  item: ClassifiedRadarItem;
  index: number;
  isPulsing: boolean;
  onStepEpisode: (showId: string, delta: number) => void;
  onSelectShow: (showId: string) => void;
  onWatchNow: (show: ShowEntry) => void;
}

function RadarCard({
  item,
  index,
  isPulsing,
  onStepEpisode,
  onSelectShow,
  onWatchNow,
}: RadarCardProps) {
  const { show, record, bucket, isBehind, displayEpisodeNumber, countdownLabel } = item;
  const mood = MOOD_MAP[show.mood];
  const accent = show.accentColor || mood.accentHex;
  const sourceLabel = show.kind === 'Anime' ? 'Anime' : 'Drama';
  const epLabel = displayEpisodeNumber
    ? `EP ${String(displayEpisodeNumber).padStart(2, '0')}`
    : `EP ${String(Math.min(show.totalEpisodes, show.episodesWatched + 1)).padStart(2, '0')}`;

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.36, delay: Math.min(idxCap(index), 0.24), ease: EASE }}
      className={`group relative overflow-hidden rounded-[8px] border border-white/[0.08] bg-[#101014] hover:border-white/[0.24] hover:shadow-[0_0_0_1px_rgba(167,139,250,0.16),0_12px_28px_-16px_rgba(0,0,0,0.75)] transition-[border-color,box-shadow] duration-300 ease-out flex items-stretch min-h-[138px] ${
        isPulsing ? 'kiseki-complete-pulse' : ''
      }`}
    >
      {/* Subtle hover ambient tint */}
      <div
        className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 ease-out"
        style={{
          background: `radial-gradient(circle at 12% 50%, ${accent}24 0%, transparent 65%)`,
        }}
        aria-hidden="true"
      />

      {/* Poster Thumbnail */}
      <button
        type="button"
        onClick={() => onSelectShow(show.id)}
        aria-label={`Open dossier for ${show.title}`}
        className="relative w-24 sm:w-[100px] shrink-0 overflow-hidden cursor-pointer border-r border-white/[0.06]"
      >
        <ArtworkFrame
          show={show}
          compact
          className="h-full w-full"
          imageClassName="transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />
      </button>

      {/* Content */}
      <div className="relative z-10 flex-1 min-w-0 p-3.5 flex flex-col justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="kiseki-mono text-[9.5px] uppercase tracking-[0.14em] px-2 py-0.5 rounded-full bg-white/[0.06] border border-white/[0.08] text-[#E4E4E7]">
              {sourceLabel}
            </span>
            <span
              className={`kiseki-mono text-[10px] uppercase tracking-[0.12em] font-medium ${
                bucket === 'behind' || isBehind ? 'text-[#A78BFA]' : 'text-[#E4E4E7]'
              }`}
            >
              {epLabel}
            </span>
          </div>

          <button
            type="button"
            onClick={() => onSelectShow(show.id)}
            className="text-left w-full cursor-pointer"
          >
            <h3 className="text-[14.5px] font-semibold tracking-[-0.015em] text-[#F4F4F5] group-hover:text-[#A78BFA] transition-colors truncate">
              {show.title}
            </h3>
          </button>

          <p className="kiseki-mono text-[10px] uppercase tracking-[0.1em] text-[#9CA3AF] mt-1 truncate">
            {countdownLabel}
            {record.nextEpisodeName ? ` · ${record.nextEpisodeName}` : ''}
          </p>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1.5 pt-1 opacity-90 group-hover:opacity-100 transition-opacity duration-200 ease-out">
          <button
            type="button"
            onClick={() => onStepEpisode(show.id, 1)}
            aria-label={`Increment episode for ${show.title}`}
            className="inline-flex items-center gap-1 rounded-[5px] bg-white/[0.08] hover:bg-[#A78BFA]/28 border border-white/[0.1] hover:border-[#A78BFA]/40 px-2.5 py-1.5 kiseki-mono text-[10px] uppercase tracking-[0.08em] text-[#F4F4F5] transition-all duration-200 ease-out cursor-pointer active:scale-95 whitespace-nowrap"
          >
            <Plus className="h-3 w-3" strokeWidth={2} />
            1 EP
          </button>

          <button
            type="button"
            onClick={() => onWatchNow(show)}
            aria-label={`Watch now ${show.title}`}
            className="inline-flex items-center gap-1 rounded-[5px] bg-[#F4F4F5] hover:bg-white hover:shadow-[0_0_16px_-4px_rgba(244,244,245,0.45)] px-2.5 py-1.5 text-[11px] font-semibold text-[#08080A] transition-all duration-200 ease-out cursor-pointer active:scale-95 whitespace-nowrap flex-1 justify-center"
          >
            <Play className="h-3 w-3 fill-current" strokeWidth={1.5} />
            Watch Now
          </button>
        </div>
      </div>
    </motion.article>
  );
}

function idxCap(index: number): number {
  return index * 0.04;
}
