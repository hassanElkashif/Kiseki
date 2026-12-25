import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Bookmark, Check, Crown, Minus, Plus, Trash2, X } from 'lucide-react';
import { MOOD_MAP, MOOD_STAMPS } from '../data/seed';
import type {
  KisekiSettings,
  MoodStampId,
  ShowEntry,
  ShowTrailer,
  WatchStatus,
} from '../types';
import { formatEpisodeReadout, formatIndex, getProgressPercent } from '../utils/archive';
import { ArtworkFrame } from './ArtworkFrame';
import { WatchNowBar } from './WatchNowBar';

interface ShowDetailModalProps {
  show: ShowEntry;
  settings: KisekiSettings;
  isFavoriteHero: boolean;
  isPinnedQuote: boolean;
  recentPulseId: string | null;
  disableEscape?: boolean;
  onClose: () => void;
  onStepEpisode: (showId: string, delta: number) => void;
  onUpdateStatus: (showId: string, status: WatchStatus) => void;
  onUpdateScore: (showId: string, score: number) => void;
  onUpdateMood: (showId: string, mood: MoodStampId) => void;
  onUpdateReflection: (showId: string, quote: string, reflection: string) => void;
  onUpdateShowMeta: (
    showId: string,
    patch: Partial<Pick<ShowEntry, 'imdbId' | 'tmdbId' | 'trailer' | 'watchProviders'>>
  ) => void;
  onOpenPlayer: (mode: 'trailer' | 'local', trailer?: ShowTrailer | null) => void;
  onOpenSettings: () => void;
  onNotify: (msg: string) => void;
  onSetFavoriteHero: (showId: string) => void;
  onPinQuote: (showId: string) => void;
  onDeleteShow: (showId: string) => void;
}

const STATUS_OPTIONS: { id: WatchStatus; label: string }[] = [
  { id: 'watching', label: 'Watching' },
  { id: 'completed', label: 'Completed' },
  { id: 'planned', label: 'Planning' },
  { id: 'paused', label: 'Paused' },
  { id: 'dropped', label: 'Dropped' },
];

export function ShowDetailModal({
  show,
  settings,
  isFavoriteHero,
  isPinnedQuote,
  recentPulseId,
  disableEscape = false,
  onClose,
  onStepEpisode,
  onUpdateStatus,
  onUpdateScore,
  onUpdateMood,
  onUpdateReflection,
  onUpdateShowMeta,
  onOpenPlayer,
  onOpenSettings,
  onNotify,
  onSetFavoriteHero,
  onPinQuote,
  onDeleteShow,
}: ShowDetailModalProps) {
  const [quoteDraft, setQuoteDraft] = useState(show.quote);
  const [reflectionDraft, setReflectionDraft] = useState(show.reflection);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setQuoteDraft(show.quote);
    setReflectionDraft(show.reflection);
  }, [show.id, show.quote, show.reflection]);

  useEffect(() => {
    if (disableEscape) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, disableEscape]);

  const mood = MOOD_MAP[show.mood];
  const ambientColor = show.accentColor || mood.accentHex;
  const pct = getProgressPercent(show);
  const isComplete = show.status === 'completed';
  const isPulsing = recentPulseId === show.id;

  const handleSaveNotes = () => {
    onUpdateReflection(show.id, quoteDraft.trim() || show.quote, reflectionDraft.trim());
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1600);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dossier-title"
    >
      {/* Dim backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        onClick={onClose}
        className="absolute inset-0 bg-[#050507]/82 backdrop-blur-md"
      />

      {/* Editorial Bento Dossier Card */}
      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 12, scale: 0.985 }}
        transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
        className={`kiseki-glass relative z-10 w-full max-w-[960px] max-h-[90vh] overflow-y-auto rounded-[24px] ${
          isPulsing ? 'kiseki-complete-pulse' : ''
        }`}
      >
        {/* Ambient radial bleed tinted to AniList cover color or mood hue */}
        <div
          className="absolute -top-24 -left-16 h-80 w-96 rounded-full blur-3xl pointer-events-none opacity-28"
          style={{ backgroundColor: ambientColor }}
          aria-hidden="true"
        />

        {/* Hero Banner with oversized ghosted title typography behind artwork */}
        <div className="relative h-60 sm:h-72 w-full overflow-hidden rounded-t-[24px] border-b border-white/[0.08]">
          <ArtworkFrame show={show} preferBanner className="h-full w-full" />
          <div
            className="absolute inset-0 bg-gradient-to-t from-[#0E0E12] via-[#0E0E12]/52 to-[#0E0E12]/25"
            aria-hidden="true"
          />

          {/* Ghosted oversized typography */}
          <div
            className="absolute inset-x-0 bottom-8 flex items-center justify-center overflow-hidden pointer-events-none select-none"
            aria-hidden="true"
          >
            <span className="kiseki-serif italic text-[78px] sm:text-[128px] leading-none text-white/[0.07] whitespace-nowrap">
              {show.title.split(':')[0]}
            </span>
          </div>

          {/* Close & Top Meta */}
          <div className="absolute top-4 inset-x-5 flex items-center justify-between gap-3 z-10">
            <div className="flex items-center gap-2.5 kiseki-mono text-[10px] uppercase tracking-[0.2em] text-[#E4E4E7]/85">
              <span>{formatIndex(show.index)}</span>
              <span aria-hidden="true">·</span>
              <span>{show.kind}</span>
              <span aria-hidden="true">·</span>
              <span>{show.year}</span>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close dossier"
              className="kiseki-glass h-8 w-8 rounded-full flex items-center justify-center text-[#D4D4D8] hover:text-[#F4F4F5] transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" strokeWidth={1.5} />
            </button>
          </div>

          {/* Title & Original Script Badge */}
          <div className="absolute bottom-5 inset-x-6 flex flex-col sm:flex-row sm:items-end justify-between gap-3 z-10">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-black/45 border border-white/[0.1] backdrop-blur-md mb-2">
                <span className="kiseki-mono text-[10px] tracking-[0.14em] text-[#E4E4E7]">
                  {show.originalTitle}
                </span>
              </div>
              <h2
                id="dossier-title"
                className="text-2xl sm:text-4xl font-semibold tracking-[-0.03em] text-[#F4F4F5] leading-tight"
              >
                {show.title}
              </h2>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onSetFavoriteHero(show.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                  isFavoriteHero
                    ? 'bg-[#A78BFA]/20 border-[#A78BFA]/45 text-[#F4F4F5]'
                    : 'bg-black/40 border-white/[0.1] text-[#D4D4D8] hover:text-[#F4F4F5]'
                }`}
              >
                <Crown className="h-3 w-3 text-[#A78BFA]" strokeWidth={1.5} />
                {isFavoriteHero ? '#1 All-Time' : 'Set #1'}
              </button>
              <button
                type="button"
                onClick={() => onPinQuote(show.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                  isPinnedQuote
                    ? 'bg-white/[0.14] border-white/[0.22] text-[#F4F4F5]'
                    : 'bg-black/40 border-white/[0.1] text-[#D4D4D8] hover:text-[#F4F4F5]'
                }`}
              >
                <Bookmark className="h-3 w-3" strokeWidth={1.5} />
                {isPinnedQuote ? 'Quote Pinned' : 'Pin Quote'}
              </button>
            </div>
          </div>
        </div>

        {/* Content Bento Body */}
        <div className="p-5 sm:p-7 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left 7 cols: Quote + Reflection + Mood Switcher */}
          <div className="lg:col-span-7 flex flex-col gap-5">
            {/* Editable Quote & Reflection */}
            <div className="rounded-2xl bg-white/[0.025] border border-white/[0.07] p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="dossier-quote-input"
                  className="kiseki-mono text-[10px] uppercase tracking-[0.2em] text-[#71717A]"
                >
                  Personal Quote &amp; Note
                </label>
                <button
                  type="button"
                  onClick={handleSaveNotes}
                  className="inline-flex items-center gap-1.5 kiseki-mono text-[10px] uppercase tracking-[0.14em] text-[#A78BFA] hover:text-[#C4B5FD] transition-colors cursor-pointer"
                >
                  {savedNotice ? (
                    <>
                      <Check className="h-3 w-3" strokeWidth={1.75} />
                      Saved
                    </>
                  ) : (
                    'Save Note'
                  )}
                </button>
              </div>

              <textarea
                id="dossier-quote-input"
                rows={2}
                value={quoteDraft}
                onChange={(e) => setQuoteDraft(e.target.value)}
                placeholder="A line worth keeping..."
                className="w-full resize-none bg-transparent border-0 p-0 kiseki-serif italic text-[22px] sm:text-[25px] leading-[1.28] text-[#F4F4F5] placeholder:text-[#52525B] focus:outline-none"
              />

              <div className="h-[1px] bg-white/[0.07]" />

              <textarea
                aria-label="Personal reflection"
                rows={3}
                value={reflectionDraft}
                onChange={(e) => setReflectionDraft(e.target.value)}
                placeholder="Write a brief atmospheric reflection..."
                className="w-full resize-none bg-transparent border-0 p-0 text-[13px] leading-relaxed text-[#A1A1AA] placeholder:text-[#52525B] focus:outline-none"
              />
            </div>

            {/* Mood Stamp Selector */}
            <div className="flex flex-col gap-2.5">
              <span className="kiseki-mono text-[10px] uppercase tracking-[0.2em] text-[#71717A]">
                Mood Stamp
              </span>
              <div className="flex flex-wrap gap-2">
                {MOOD_STAMPS.map((m) => {
                  const active = show.mood === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onUpdateMood(show.id, m.id)}
                      className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-medium border transition-colors cursor-pointer ${
                        active
                          ? 'bg-white/[0.1] border-white/[0.24] text-[#F4F4F5]'
                          : 'bg-transparent border-white/[0.07] text-[#8B8B96] hover:text-[#E4E4E7]'
                      }`}
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: m.accentHex }}
                        aria-hidden="true"
                      />
                      <span>{m.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* AniList Synopsis (plain text) */}
            {show.synopsis && (
              <div className="flex flex-col gap-1.5">
                <span className="kiseki-mono text-[10px] uppercase tracking-[0.2em] text-[#9CA3AF]">
                  Synopsis
                </span>
                <p className="text-[13px] leading-relaxed text-[#D4D4D8] line-clamp-5">
                  {show.synopsis}
                </p>
              </div>
            )}

            {/* Quirky Vibe Traits + AniList Genres */}
            <div className="flex flex-col gap-2">
              <span className="kiseki-mono text-[10px] uppercase tracking-[0.2em] text-[#9CA3AF]">
                {show.genres && show.genres.length > 0 ? 'Genres & Atmosphere' : 'Atmosphere Traits'}
              </span>
              <div className="flex flex-wrap gap-2">
                {(() => {
                  const unique = new Map<string, string>();
                  const addTag = (raw: string) => {
                    const trimmed = raw.trim();
                    if (!trimmed) return;
                    const normalized = trimmed.toLowerCase();
                    if (!unique.has(normalized)) unique.set(normalized, trimmed);
                  };
                  if (show.genres && show.genres.length > 0) {
                    show.genres.forEach(addTag);
                    let extraCount = 0;
                    for (const trait of show.traits) {
                      const normalized = trait.trim().toLowerCase();
                      if (normalized && !unique.has(normalized) && extraCount < 2) {
                        unique.set(normalized, trait.trim());
                        extraCount += 1;
                      }
                    }
                  } else {
                    show.traits.forEach(addTag);
                  }
                  return Array.from(unique.entries()).map(([key, trait]) => (
                    <span
                      key={key}
                      className="rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1 text-[11px] text-[#E4E4E7]"
                    >
                      {trait}
                    </span>
                  ));
                })()}
              </div>
            </div>
          </div>

          {/* Right 5 cols: Episode Stepper + Cast + Streaming + Studio */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            {/* Tactile Episode Stepper Tile */}
            <div className="rounded-2xl bg-[#101014] border border-white/[0.08] p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <span className="kiseki-mono text-[10px] uppercase tracking-[0.2em] text-[#9CA3AF]">
                  Progress
                </span>
                <span className="kiseki-mono text-[11px] uppercase tracking-[0.14em] text-[#A78BFA]">
                  {pct}% · {show.status}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="kiseki-mono text-2xl font-medium tracking-tight text-[#F4F4F5]">
                  {formatEpisodeReadout(show.episodesWatched, show.totalEpisodes)}
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={show.episodesWatched <= 0}
                    onClick={() => onStepEpisode(show.id, -1)}
                    aria-label="Remove one episode"
                    className="h-9 w-9 rounded-lg border border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.1] disabled:opacity-30 flex items-center justify-center text-[#E4E4E7] transition-all cursor-pointer active:scale-90"
                  >
                    <Minus className="h-4 w-4" strokeWidth={1.5} />
                  </button>
                  <button
                    type="button"
                    disabled={isComplete}
                    onClick={() => onStepEpisode(show.id, 1)}
                    aria-label="Add one episode"
                    className="h-9 w-9 rounded-lg border border-white/[0.14] bg-white/[0.1] hover:bg-[#A78BFA]/30 disabled:opacity-30 flex items-center justify-center text-[#F4F4F5] transition-all cursor-pointer active:scale-90"
                  >
                    <Plus className="h-4 w-4" strokeWidth={1.5} />
                  </button>
                </div>
              </div>

              <div className="h-[2px] w-full rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  style={{
                    width: `${pct}%`,
                    backgroundColor: isComplete ? '#A78BFA' : ambientColor,
                  }}
                />
              </div>

              {/* 5-Status Switcher (Syncs to AniList when connected) */}
              <div className="flex flex-wrap gap-1.5 pt-1">
                {STATUS_OPTIONS.map((opt) => {
                  const active = show.status === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdateStatus(show.id, opt.id)}
                      className={`px-2.5 py-1 rounded-full kiseki-mono text-[9.5px] uppercase tracking-[0.1em] border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#A78BFA]/20 border-[#A78BFA]/45 text-[#F4F4F5]'
                          : 'bg-white/[0.02] border-white/[0.07] text-[#9CA3AF] hover:text-[#F4F4F5]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Smart One-Click Watch Now Action Bar */}
            <WatchNowBar
              show={show}
              settings={settings}
              onUpdateShowMeta={onUpdateShowMeta}
              onOpenPlayer={onOpenPlayer}
              onOpenSettings={onOpenSettings}
              onNotify={onNotify}
            />

            {/* Studio / Rating Metadata */}
            <div className="rounded-2xl bg-[#101014] border border-white/[0.08] p-4 grid grid-cols-2 gap-3 text-[12px]">
              <div>
                <p className="kiseki-mono text-[10px] uppercase tracking-[0.16em] text-[#9CA3AF]">
                  Studio / Network
                </p>
                <p className="text-[#E4E4E7] mt-1 font-medium">{show.studio}</p>
              </div>
              <div>
                <label
                  htmlFor="dossier-score-input"
                  className="kiseki-mono text-[10px] uppercase tracking-[0.16em] text-[#9CA3AF] block"
                >
                  Score (/ 10)
                </label>
                <input
                  id="dossier-score-input"
                  type="number"
                  min={0.5}
                  max={10}
                  step={0.1}
                  value={show.rating}
                  onChange={(e) => {
                    const val = Number.parseFloat(e.target.value);
                    if (Number.isFinite(val)) {
                      onUpdateScore(show.id, Math.min(10, Math.max(0.5, Number(val.toFixed(1)))));
                    }
                  }}
                  className="kiseki-mono text-[#E4E4E7] mt-1 w-20 bg-white/[0.04] border border-white/[0.1] rounded-[6px] px-2 py-0.5 text-[12.5px] focus:outline-none focus:border-[#A78BFA]/70"
                />
              </div>
              {show.director && (
                <div className="col-span-2 pt-2 border-t border-white/[0.06]">
                  <p className="kiseki-mono text-[10px] uppercase tracking-[0.16em] text-[#9CA3AF]">
                    Direction
                  </p>
                  <p className="text-[#D4D4D8] mt-1">{show.director}</p>
                </div>
              )}
            </div>

            {/* Compact Overlapping Cast Avatars */}
            <div className="rounded-2xl bg-[#101014] border border-white/[0.08] p-4 flex flex-col gap-3">
              <span className="kiseki-mono text-[10px] uppercase tracking-[0.2em] text-[#9CA3AF]">
                Key Cast
              </span>
              <div className="flex items-center justify-between gap-3">
                <div className="flex -space-x-2.5">
                  {show.cast.slice(0, 4).map((member) => (
                    <div
                      key={member.name}
                      title={`${member.name} — ${member.role}`}
                      className="h-9 w-9 rounded-full bg-[#17171D] border border-white/[0.14] ring-2 ring-[#101014] flex items-center justify-center kiseki-mono text-[10px] text-[#E4E4E7]"
                    >
                      {member.initials}
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-[#9CA3AF] truncate text-right">
                  {show.cast.map((c) => c.name.split(' ')[0]).join(', ')}
                </p>
              </div>
            </div>

            {/* Streaming Badges */}
            <div className="flex items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-1.5">
                {show.streaming.map((platform) => (
                  <span
                    key={platform}
                    className="kiseki-mono text-[10px] uppercase tracking-[0.12em] px-2.5 py-1 rounded-full border border-white/[0.08] bg-white/[0.03] text-[#E4E4E7]/85"
                  >
                    {platform}
                  </span>
                ))}
              </div>

              <button
                type="button"
                onClick={() => onDeleteShow(show.id)}
                aria-label={`Remove ${show.title} from archive`}
                className="inline-flex items-center gap-1 text-[11px] text-[#9CA3AF] hover:text-rose-400 transition-colors cursor-pointer shrink-0"
              >
                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                Remove
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
