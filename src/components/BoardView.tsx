import { useMemo, useRef, useState } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import { ArrowUpRight, Plus, RotateCw } from 'lucide-react';
import { MOOD_MAP, MOOD_STAMPS } from '../data/seed';
import type { MoodStampId, ShowEntry } from '../types';
import {
  extractAvailableGenres,
  filterShows,
  formatEpisodeReadout,
  formatIndex,
} from '../utils/archive';
import { ArtworkFrame } from './ArtworkFrame';

interface BoardViewProps {
  shows: ShowEntry[];
  activeMood: MoodStampId | 'all';
  onChangeMood: (mood: MoodStampId | 'all') => void;
  onSelectShow: (showId: string) => void;
  onStepEpisode: (showId: string, delta: number) => void;
  onCycleMood: (showId: string) => void;
  onOpenPin: () => void;
  onHoverShowMood: (accentHex: string | null) => void;
  recentPulseId: string | null;
}

const UNIFIED_EASE = [0.22, 1, 0.36, 1] as const;

interface QuoteManifesto {
  id: string;
  quote: string;
  jpWatermark: string;
  attribution: string;
  mood: MoodStampId;
  spanClass: string;
  radiusClass: string;
  linkedShowId?: string;
}

type EditorialSlot =
  | { kind: 'show'; show: ShowEntry; spanClass: string; radiusClass: string; preferBanner: boolean; isPortrait: boolean }
  | { kind: 'manifesto'; item: QuoteManifesto };

const MANIFESTOS: QuoteManifesto[] = [
  {
    id: 'manifesto-stillness',
    quote: 'Stillness remembers what speed forgets.',
    jpWatermark: '記憶の余白',
    attribution: 'Note 01 · Melancholic Rain',
    mood: 'melancholic-rain',
    spanClass: 'md:col-span-6 lg:col-span-4 min-h-[250px] lg:h-[268px]',
    radiusClass: 'rounded-[4px]',
    linkedShowId: 'frieren',
  },
  {
    id: 'manifesto-night',
    quote: 'Late-night frames hold the honesty daylight edits out.',
    jpWatermark: '夜の静寂',
    attribution: 'Note 02 · Slow-Burn Yearning',
    mood: 'slow-burn-yearning',
    spanClass: 'md:col-span-6 lg:col-span-5 min-h-[240px] lg:h-[272px]',
    radiusClass: 'rounded-[6px]',
    linkedShowId: 'encounter',
  },
  {
    id: 'manifesto-echo',
    quote: 'Some stories never end when the screen fades to black.',
    jpWatermark: '余韻',
    attribution: 'Note 03 · Archive Ethos',
    mood: 'cozy-solitude',
    spanClass: 'md:col-span-12 lg:col-span-4 min-h-[230px] lg:h-[256px]',
    radiusClass: 'rounded-[4px]',
    linkedShowId: 'violet-evergarden',
  },
];

interface ParallaxArtworkCardProps {
  show: ShowEntry;
  spanClass: string;
  radiusClass: string;
  preferBanner: boolean;
  indexInView: number;
  isHovered: boolean;
  isPulsing: boolean;
  onHoverStart: () => void;
  onHoverEnd: () => void;
  onSelectShow: (id: string) => void;
  onStepEpisode: (id: string, delta: number) => void;
  onCycleMood: (id: string) => void;
}

function ParallaxArtworkCard({
  show,
  spanClass,
  radiusClass,
  preferBanner,
  indexInView,
  isHovered,
  isPulsing,
  onHoverStart,
  onHoverEnd,
  onSelectShow,
  onStepEpisode,
  onCycleMood,
}: ParallaxArtworkCardProps) {
  const frameRef = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({
    target: frameRef,
    offset: ['start end', 'end start'],
  });
  const yShift = useTransform(scrollYProgress, [0, 1], [-18, 18]);

  const moodMeta = MOOD_MAP[show.mood];
  const glowAccent = show.accentColor || moodMeta.accentHex;
  const isComplete = show.status === 'completed';

  return (
    <motion.article
      ref={frameRef}
      layout
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.52,
        delay: Math.min(indexInView * 0.05, 0.36),
        ease: UNIFIED_EASE,
      }}
      onMouseEnter={onHoverStart}
      onMouseLeave={onHoverEnd}
      className={`group relative overflow-hidden bg-[#101014] border border-white/[0.07] hover:border-white/[0.24] hover:shadow-[0_0_0_1px_rgba(167,139,250,0.18),0_18px_38px_-18px_rgba(0,0,0,0.78)] transition-[border-color,box-shadow] duration-300 ease-out ${radiusClass} ${spanClass} ${
        isPulsing ? 'kiseki-complete-pulse' : ''
      }`}
    >
      {/* Full-bleed artwork with subtle scroll-linked parallax shift */}
      <button
        type="button"
        onClick={() => onSelectShow(show.id)}
        aria-label={`Open dossier for ${show.title}`}
        className="absolute inset-0 w-full h-full text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#A78BFA]/70"
      >
        <motion.div
          style={{ y: yShift }}
          className="absolute -inset-y-6 inset-x-0 will-change-transform"
        >
          <ArtworkFrame
            show={show}
            preferBanner={preferBanner}
            className="h-full w-full"
            imageClassName="transition-transform duration-300 ease-out group-hover:scale-[1.03]"
          />
        </motion.div>

        {/* Whisper-thin ambient color glow only on hover */}
        <div
          className="absolute inset-0 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-300 ease-out z-10"
          style={{
            background: `radial-gradient(ellipse 80% 60% at 50% 95%, ${glowAccent}35 0%, transparent 65%)`,
          }}
          aria-hidden="true"
        />

        {/* Quiet artwork at rest; rich dark gradient scrim fades in smoothly on hover/focus */}
        <div
          className="absolute inset-0 pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-300 ease-out bg-gradient-to-t from-[#08080A]/92 via-[#08080A]/26 to-[#08080A]/62 z-10"
          aria-hidden="true"
        />

        {/* Top corner index & native title — hidden at rest so gallery breathes */}
        <div className="absolute top-3.5 inset-x-4 flex items-center justify-between gap-2 z-20 opacity-0 -translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 group-focus-within:opacity-100 group-focus-within:translate-y-0 transition-all duration-300 ease-out">
          <span className="kiseki-mono text-[10px] tracking-[0.22em] uppercase text-[#F4F4F5]/90">
            {formatIndex(show.index)}
          </span>
          <span className="kiseki-mono text-[10px] tracking-[0.14em] uppercase text-[#D4D4D8]/85 truncate">
            {show.originalTitle}
          </span>
        </div>

        {/* Bottom title + metadata — slides up smoothly on hover */}
        <div className="absolute bottom-14 inset-x-4 z-20 opacity-0 translate-y-1.5 group-hover:opacity-100 group-hover:translate-y-0 group-focus-within:opacity-100 group-focus-within:translate-y-0 transition-all duration-300 ease-out">
          <h2 className="text-[16px] sm:text-[18px] font-semibold tracking-[-0.02em] text-[#F4F4F5] truncate drop-shadow-[0_2px_12px_rgba(0,0,0,0.85)]">
            {show.title}
          </h2>
          <div className="flex items-center gap-2 mt-0.5 kiseki-mono text-[10px] uppercase tracking-[0.14em] text-[#D4D4D8]/90">
            <span>{show.kind}</span>
            <span aria-hidden="true">·</span>
            <span>{formatEpisodeReadout(show.episodesWatched, show.totalEpisodes)}</span>
          </div>
        </div>
      </button>

      {/* Hover/Focus Frosted Glass Floating Action Bar */}
      <div
        className={`absolute bottom-2.5 inset-x-2.5 z-30 transition-all duration-300 ease-out ${
          isHovered
            ? 'opacity-100 translate-y-0 pointer-events-auto'
            : 'opacity-0 translate-y-1.5 pointer-events-none group-focus-within:opacity-100 group-focus-within:translate-y-0 group-focus-within:pointer-events-auto'
        }`}
      >
        <div className="kiseki-glass rounded-[6px] border border-white/[0.14] border-t-white/[0.24] shadow-[inset_0_1px_0_rgba(255,255,255,0.18)] px-2 py-1.5 flex items-center justify-between gap-1.5">
          <button
            type="button"
            disabled={isComplete}
            onClick={(e) => {
              e.stopPropagation();
              onStepEpisode(show.id, 1);
            }}
            aria-label={`Add one episode to ${show.title}`}
            className={`inline-flex items-center gap-1 rounded-[4px] px-2.5 py-1 text-[10.5px] kiseki-mono uppercase tracking-[0.08em] transition-all duration-200 ease-out whitespace-nowrap shrink-0 cursor-pointer ${
              isComplete
                ? 'text-[#A78BFA]/85 cursor-default'
                : 'bg-white/[0.12] hover:bg-[#A78BFA]/30 hover:border-[#A78BFA]/40 text-[#F4F4F5] active:scale-95'
            }`}
          >
            {!isComplete && <Plus className="h-3 w-3" strokeWidth={1.75} />}
            {isComplete ? 'Done' : '1 EP'}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onCycleMood(show.id);
            }}
            aria-label={`Switch mood stamp for ${show.title}`}
            className="inline-flex items-center gap-1.5 rounded-[4px] px-2 py-1 text-[10.5px] text-[#E4E4E7] hover:bg-white/[0.1] transition-colors truncate min-w-0 cursor-pointer"
          >
            <span
              className="h-1.5 w-1.5 rounded-full shrink-0"
              style={{ backgroundColor: moodMeta.accentHex }}
              aria-hidden="true"
            />
            <span className="truncate">{moodMeta.shortLabel}</span>
            <RotateCw className="h-2.5 w-2.5 opacity-60 shrink-0" strokeWidth={1.5} />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectShow(show.id);
            }}
            aria-label={`View details for ${show.title}`}
            className="inline-flex items-center justify-center rounded-[4px] p-1 text-[#E4E4E7] hover:bg-white/[0.1] transition-colors shrink-0 cursor-pointer"
          >
            <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.5} />
          </button>
        </div>
      </div>
    </motion.article>
  );
}

export function BoardView({
  shows,
  activeMood,
  onChangeMood,
  onSelectShow,
  onStepEpisode,
  onCycleMood,
  onOpenPin,
  onHoverShowMood,
  recentPulseId,
}: BoardViewProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [activeGenre, setActiveGenre] = useState<string>('all');

  const availableGenres = useMemo(
    () => extractAvailableGenres(shows, 10),
    [shows]
  );

  const visibleShows = useMemo(
    () => filterShows(shows, activeMood, '', activeGenre),
    [shows, activeMood, activeGenre]
  );

  // Compose an asymmetric museum-grade editorial rhythm when viewing All Moods & All Genres
  const slots: EditorialSlot[] = useMemo(() => {
    if (activeMood !== 'all' || activeGenre !== 'all') {
      return visibleShows.map((show, idx) => {
        const isWide = show.format === 'still' || idx % 5 === 2;
        return {
          kind: 'show',
          show,
          spanClass: isWide
            ? 'md:col-span-6 lg:col-span-7 aspect-[16/9] lg:h-[340px] lg:aspect-auto'
            : idx % 3 === 0
              ? 'md:col-span-6 lg:col-span-5 aspect-[3/4] lg:h-[420px] lg:aspect-auto'
              : 'md:col-span-6 lg:col-span-4 aspect-square lg:h-[340px] lg:aspect-auto',
          radiusClass: idx % 2 === 0 ? 'rounded-[4px]' : 'rounded-[8px]',
          preferBanner: isWide,
          isPortrait: !isWide,
        };
      });
    }

    // Curated asymmetric 12-column gallery wall with tall posters, wide stills, squares, and 3 typographic quote plates
    const rhythm: { spanClass: string; radiusClass: string; preferBanner: boolean; isPortrait: boolean }[] = [
      // Row 1-2 anchor: tall 2:3 vertical hero poster (left 4 cols) + wide 16:9 still (right 8 cols)
      { spanClass: 'md:col-span-6 lg:col-span-4 lg:row-span-2 aspect-[2/3] lg:aspect-auto lg:h-[620px]', radiusClass: 'rounded-[4px]', preferBanner: false, isPortrait: true },
      { spanClass: 'md:col-span-6 lg:col-span-8 aspect-[16/9] lg:aspect-auto lg:h-[336px]', radiusClass: 'rounded-[6px]', preferBanner: true, isPortrait: false },
      // Under wide still: square tile + manifesto A inserted right after idx 2
      { spanClass: 'md:col-span-6 lg:col-span-4 aspect-square lg:aspect-auto lg:h-[268px]', radiusClass: 'rounded-[4px]', preferBanner: true, isPortrait: false },
      // Next editorial band: tall poster + square + portrait offset
      { spanClass: 'md:col-span-6 lg:col-span-4 aspect-[2/3] lg:aspect-auto lg:h-[460px]', radiusClass: 'rounded-[6px]', preferBanner: false, isPortrait: true },
      { spanClass: 'md:col-span-6 lg:col-span-4 aspect-[4/5] lg:aspect-auto lg:h-[460px]', radiusClass: 'rounded-[4px]', preferBanner: false, isPortrait: true },
      { spanClass: 'md:col-span-6 lg:col-span-4 aspect-[3/4] lg:aspect-auto lg:h-[460px]', radiusClass: 'rounded-[8px]', preferBanner: true, isPortrait: true },
      // Mid-band: manifesto B (5 cols) + wide landscape drama still (7 cols)
      { spanClass: 'md:col-span-6 lg:col-span-7 aspect-[16/9] lg:aspect-auto lg:h-[272px]', radiusClass: 'rounded-[4px]', preferBanner: true, isPortrait: false },
      // Lower gallery band: 2 tall posters + 1 square + wide finale + manifesto C
      { spanClass: 'md:col-span-6 lg:col-span-3 aspect-[2/3] lg:aspect-auto lg:h-[420px]', radiusClass: 'rounded-[6px]', preferBanner: false, isPortrait: true },
      { spanClass: 'md:col-span-6 lg:col-span-5 aspect-[4/3] lg:aspect-auto lg:h-[420px]', radiusClass: 'rounded-[4px]', preferBanner: true, isPortrait: false },
      { spanClass: 'md:col-span-12 lg:col-span-8 aspect-[16/9] lg:aspect-auto lg:h-[256px]', radiusClass: 'rounded-[6px]', preferBanner: true, isPortrait: false },
    ];

    const out: EditorialSlot[] = [];
    visibleShows.forEach((show, idx) => {
      const pattern = rhythm[idx % rhythm.length];
      out.push({
        kind: 'show',
        show,
        spanClass: pattern.spanClass,
        radiusClass: pattern.radiusClass,
        preferBanner: pattern.preferBanner,
        isPortrait: pattern.isPortrait,
      });

      if (idx === 2) out.push({ kind: 'manifesto', item: MANIFESTOS[0] });
      if (idx === 5) out.push({ kind: 'manifesto', item: MANIFESTOS[1] });
      if (idx === 8) out.push({ kind: 'manifesto', item: MANIFESTOS[2] });
    });

    return out;
  }, [visibleShows, activeMood, activeGenre]);

  return (
    <section
      aria-label="Mood board gallery"
      className="mx-auto w-full max-w-[1320px] px-4 sm:px-6 lg:px-10 pt-22 pb-24"
    >
      {/* Editorial Header + Mood-Stamp Filter Bar */}
      <div className="flex flex-col gap-5 mb-8 sm:mb-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/[0.08] pb-5">
          <div>
            <p className="kiseki-mono text-[10px] uppercase tracking-[0.26em] text-[#9CA3AF] mb-2">
              Archive Canvas · 記憶の断片
            </p>
            <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-semibold tracking-[-0.032em] leading-[1.06] text-[#F4F4F5] text-balance max-w-[18ch] md:max-w-none">
              Frames that stay{' '}
              <span className="kiseki-serif italic font-normal text-[#A78BFA]/95 tracking-normal">
                long after
              </span>{' '}
              the credits.
            </h1>
          </div>
          <div className="kiseki-mono text-[11px] uppercase tracking-[0.2em] text-[#9CA3AF] whitespace-nowrap shrink-0">
            {formatIndex(visibleShows.length)} / {formatIndex(shows.length)} Plates
          </div>
        </div>

        {/* Minimal Mood-Stamp Filter Pill Bar */}
        <div
          role="group"
          aria-label="Filter by mood stamp"
          className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar"
        >
          <button
            type="button"
            aria-pressed={activeMood === 'all'}
            onClick={() => onChangeMood('all')}
            className={`px-3.5 py-1.5 rounded-full text-[11.5px] font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer border focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#A78BFA]/70 ${
              activeMood === 'all'
                ? 'bg-[#F4F4F5] text-[#08080A] border-[#F4F4F5]'
                : 'bg-[#101014]/80 text-[#9CA3AF] border-white/[0.08] hover:text-[#F4F4F5] hover:border-white/[0.18]'
            }`}
          >
            All Moods
          </button>

          {MOOD_STAMPS.map((mood) => {
            const isSelected = activeMood === mood.id;
            return (
              <button
                key={mood.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onChangeMood(mood.id)}
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-full text-[11.5px] font-medium transition-all duration-200 ease-out whitespace-nowrap shrink-0 cursor-pointer border focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#A78BFA]/70 ${
                  isSelected
                    ? 'bg-[#17171D] text-[#F4F4F5] border-white/[0.24]'
                    : 'bg-[#101014]/80 text-[#9CA3AF] border-white/[0.08] hover:text-[#F4F4F5] hover:border-white/[0.2]'
                }`}
              >
                <span
                  className="h-1.5 w-1.5 rounded-full shrink-0"
                  style={{
                    backgroundColor: mood.accentHex,
                    opacity: isSelected ? 1 : 0.65,
                  }}
                  aria-hidden="true"
                />
                <span>{mood.label}</span>
              </button>
            );
          })}
        </div>

        {/* Compact Scrollable Genre Quick-Filter Strip */}
        {availableGenres.length > 0 && (
          <div
            role="group"
            aria-label="Filter by genre"
            className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar -mt-2"
          >
            <span className="kiseki-mono text-[9.5px] uppercase tracking-[0.18em] text-[#71717A] mr-1 shrink-0">
              Genre
            </span>
            <button
              type="button"
              aria-pressed={activeGenre === 'all'}
              onClick={() => setActiveGenre('all')}
              className={`px-2.5 py-1 rounded-full kiseki-mono text-[10px] uppercase tracking-[0.1em] transition-all duration-200 ease-out whitespace-nowrap shrink-0 cursor-pointer border focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#A78BFA]/70 ${
                activeGenre === 'all'
                  ? 'bg-white/[0.12] text-[#F4F4F5] border-white/[0.24]'
                  : 'bg-transparent text-[#9CA3AF] border-white/[0.07] hover:text-[#F4F4F5] hover:border-white/[0.18]'
              }`}
            >
              All
            </button>
            {availableGenres.map((genre) => {
              const isSelected = activeGenre.toLowerCase() === genre.toLowerCase();
              return (
                <button
                  key={genre}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setActiveGenre(isSelected ? 'all' : genre)}
                  className={`px-2.5 py-1 rounded-full kiseki-mono text-[10px] uppercase tracking-[0.1em] transition-all duration-200 ease-out whitespace-nowrap shrink-0 cursor-pointer border focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#A78BFA]/70 ${
                    isSelected
                      ? 'bg-[#A78BFA]/20 text-[#F4F4F5] border-[#A78BFA]/45'
                      : 'bg-transparent text-[#9CA3AF] border-white/[0.07] hover:text-[#F4F4F5] hover:border-white/[0.18]'
                  }`}
                >
                  {genre}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Empty state */}
      {visibleShows.length === 0 ? (
        <div className="kiseki-bento rounded-[6px] px-8 py-24 text-center flex flex-col items-center gap-4">
          <p className="kiseki-mono text-[11px] uppercase tracking-[0.22em] text-[#9CA3AF]">
            Empty Plate · 00
          </p>
          <p className="kiseki-serif italic text-3xl text-[#F4F4F5]">
            {activeGenre !== 'all'
              ? `No ${activeGenre} plates match this mood.`
              : 'No entries stamped with this mood yet.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 mt-2">
            {(activeMood !== 'all' || activeGenre !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  onChangeMood('all');
                  setActiveGenre('all');
                }}
                className="inline-flex items-center gap-2 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.12] px-5 py-2.5 text-[12px] font-medium text-[#F4F4F5] transition-all duration-200 ease-out cursor-pointer"
              >
                Reset Filters
              </button>
            )}
            <button
              type="button"
              onClick={onOpenPin}
              className="inline-flex items-center gap-2 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.1] px-5 py-2.5 text-[12px] font-medium text-[#F4F4F5] transition-all duration-200 ease-out cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
              Pin a Show or Note
            </button>
          </div>
        </div>
      ) : (
        /* Asymmetric 12-Column Editorial Masonry Wall */
        <motion.div
          key={`${activeMood}-${activeGenre}`}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.36, ease: UNIFIED_EASE }}
          className="grid grid-cols-1 md:grid-cols-12 gap-4 sm:gap-4 grid-flow-dense"
        >
          {slots.map((slot, idx) => {
            if (slot.kind === 'manifesto') {
              const m = slot.item;
              const moodMeta = MOOD_MAP[m.mood];
              return (
                <motion.button
                  key={m.id}
                  type="button"
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.5,
                    delay: Math.min(idx * 0.045, 0.36),
                    ease: UNIFIED_EASE,
                  }}
                  onMouseEnter={() => onHoverShowMood(moodMeta.accentHex)}
                  onMouseLeave={() => onHoverShowMood(null)}
                  onClick={() => {
                    if (m.linkedShowId && shows.some((s) => s.id === m.linkedShowId)) {
                      onSelectShow(m.linkedShowId);
                    } else {
                      onChangeMood(m.mood);
                    }
                  }}
                  className={`group relative overflow-hidden border border-white/[0.08] hover:border-white/[0.24] hover:shadow-[0_0_0_1px_rgba(167,139,250,0.16)] p-6 sm:p-7 flex flex-col justify-between text-left cursor-pointer transition-[border-color,box-shadow] duration-300 ease-out ${m.radiusClass} ${m.spanClass}`}
                  style={{
                    backgroundColor: '#0E0E13',
                    backgroundImage: `radial-gradient(ellipse 95% 85% at 100% 100%, ${moodMeta.accentHex}1F 0%, transparent 62%), radial-gradient(ellipse 70% 60% at 0% 0%, ${moodMeta.accentHex}10 0%, transparent 58%)`,
                  }}
                >
                  <span
                    aria-hidden="true"
                    className="kiseki-serif italic text-[52px] sm:text-[64px] leading-none text-white/[0.045] select-none pointer-events-none absolute -bottom-2 right-3 tracking-[0.04em]"
                  >
                    {m.jpWatermark}
                  </span>

                  <div className="relative z-10 flex items-center justify-between w-full">
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: moodMeta.accentHex }}
                      aria-hidden="true"
                    />
                    <span className="kiseki-mono text-[9.5px] uppercase tracking-[0.2em] text-[#9CA3AF]">
                      {m.attribution}
                    </span>
                  </div>

                  <p className="relative z-10 kiseki-serif italic text-[26px] sm:text-[31px] leading-[1.16] text-[#F4F4F5] max-w-[22ch] my-4">
                    “{m.quote}”
                  </p>

                  <span className="relative z-10 kiseki-mono text-[9.5px] uppercase tracking-[0.18em] text-[#9CA3AF] group-hover:text-[#F4F4F5] transition-colors inline-flex items-center gap-1">
                    Open Plate
                    <ArrowUpRight className="h-3 w-3" strokeWidth={1.5} />
                  </span>
                </motion.button>
              );
            }

            const { show, spanClass, radiusClass, preferBanner } = slot;
            const moodMeta = MOOD_MAP[show.mood];
            const glowAccent = show.accentColor || moodMeta.accentHex;

            return (
              <ParallaxArtworkCard
                key={show.id}
                show={show}
                spanClass={spanClass}
                radiusClass={radiusClass}
                preferBanner={preferBanner}
                indexInView={idx}
                isHovered={hoveredId === show.id}
                isPulsing={recentPulseId === show.id}
                onHoverStart={() => {
                  setHoveredId(show.id);
                  onHoverShowMood(glowAccent);
                }}
                onHoverEnd={() => {
                  setHoveredId(null);
                  onHoverShowMood(null);
                }}
                onSelectShow={onSelectShow}
                onStepEpisode={onStepEpisode}
                onCycleMood={onCycleMood}
              />
            );
          })}
        </motion.div>
      )}
    </section>
  );
}
