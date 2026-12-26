import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ExternalLink,
  Film,
  Globe,
  Loader2,
  Plus,
  RotateCw,
  Sparkles,
  Tv2,
  X,
} from 'lucide-react';
import { MOOD_MAP, MOOD_STAMPS } from '../data/seed';
import type { KisekiSettings, MoodStampId, ShowEntry, ShowTrailer } from '../types';
import {
  buildCustomWatchUrl,
  buildStremioUrl,
  buildStremioWebUrl,
} from '../utils/settings';
import {
  fetchTonightsPick,
  type PickCommitment,
  type PickMedium,
} from '../utils/tonightPick';

interface TonightsPickModalProps {
  settings: KisekiSettings;
  existingShows: ShowEntry[];
  onClose: () => void;
  onPinShow: (show: ShowEntry) => void;
  onOpenTrailer: (show: ShowEntry, trailer?: ShowTrailer | null) => void;
  onNotify: (msg: string) => void;
}

const EASE = [0.22, 1, 0.36, 1] as const;

const MEDIUM_OPTIONS: { id: PickMedium; label: string; hint: string }[] = [
  { id: 'anime', label: 'Anime', hint: 'AniList GraphQL live' },
  { id: 'kdrama', label: 'K-Drama', hint: 'Korean TV via TMDB' },
  { id: 'cdrama', label: 'C-Drama', hint: 'Chinese TV via TMDB' },
  { id: 'surprise', label: 'Surprise Me', hint: 'Any medium' },
];

const COMMITMENT_OPTIONS: { id: PickCommitment; label: string; hint: string }[] = [
  { id: 'short', label: 'Short', hint: '≤ 12 episodes' },
  { id: 'standard', label: 'Standard', hint: '13 – 24 episodes' },
  { id: 'long', label: 'Long', hint: '25+ episodes' },
];

export function TonightsPickModal({
  settings,
  existingShows,
  onClose,
  onPinShow,
  onOpenTrailer,
  onNotify,
}: TonightsPickModalProps) {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [medium, setMedium] = useState<PickMedium>('anime');
  const [mood, setMood] = useState<MoodStampId>('melancholic-rain');
  const [commitment, setCommitment] = useState<PickCommitment>('short');

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pick, setPick] = useState<ShowEntry | null>(null);
  const [seenIds, setSeenIds] = useState<string[]>([]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const runDiscovery = async (
    nextMedium: PickMedium,
    nextMood: MoodStampId,
    nextCommitment: PickCommitment,
    excludeList: string[]
  ) => {
    setStep(4);
    setIsLoading(true);
    setError(null);

    const outcome = await fetchTonightsPick(
      { medium: nextMedium, mood: nextMood, commitment: nextCommitment },
      excludeList
    );

    setIsLoading(false);
    if (!outcome.result) {
      setError(outcome.error || 'No match found. Try different filters.');
      setPick(null);
      return;
    }

    setPick(outcome.result.show);
    setSeenIds((prev) => [...prev, outcome.result!.show.id].slice(-12));
  };

  const isPinned = Boolean(
    pick &&
      existingShows.some(
        (s) =>
          (pick.anilistId && s.anilistId === pick.anilistId) ||
          (pick.tmdbId && s.tmdbId === pick.tmdbId) ||
          s.title.trim().toLowerCase() === pick.title.trim().toLowerCase()
      )
  );

  const stremioUrl = pick ? buildStremioUrl(pick) : '';
  const stremioWebUrl = pick ? buildStremioWebUrl(pick) : '';
  const customUrl = pick ? buildCustomWatchUrl(settings.customUrlTemplate, pick) : null;
  const accentHex = MOOD_MAP[mood].accentHex;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tonights-pick-title"
    >
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="absolute inset-0 bg-[#050507]/86 backdrop-blur-md"
      />

      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10, scale: 0.985 }}
        transition={{ duration: 0.3, ease: EASE }}
        className="kiseki-glass relative z-10 w-full max-w-[680px] max-h-[92vh] overflow-y-auto rounded-[22px] p-5 sm:p-7 flex flex-col gap-5"
      >
        <div
          className="absolute -top-24 left-1/2 -translate-x-1/2 h-52 w-80 rounded-full blur-3xl pointer-events-none opacity-22 transition-colors duration-500"
          style={{ backgroundColor: accentHex }}
          aria-hidden="true"
        />

        {/* Header */}
        <div className="relative z-10 flex items-start justify-between gap-3">
          <div>
            <p className="kiseki-mono text-[10px] uppercase tracking-[0.22em] text-[#9CA3AF]">
              Instant Discovery · No List Required
            </p>
            <h2
              id="tonights-pick-title"
              className="text-2xl font-semibold tracking-[-0.025em] text-[#F4F4F5] mt-1"
            >
              Tonight&apos;s{' '}
              <span className="kiseki-serif italic font-normal" style={{ color: accentHex }}>
                Pick
              </span>
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Tonight's Pick"
            className="h-8 w-8 rounded-full hover:bg-white/[0.08] flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>

        {/* 3-Step Indicator */}
        {step <= 3 && (
          <div className="relative z-10 flex items-center gap-2">
            {[
              { n: 1, label: 'Medium' },
              { n: 2, label: 'Mood' },
              { n: 3, label: 'Length' },
            ].map((item) => {
              const active = step === item.n;
              const done = step > item.n;
              return (
                <button
                  key={item.n}
                  type="button"
                  onClick={() => setStep(item.n as 1 | 2 | 3)}
                  className={`flex items-center gap-2 rounded-full px-3 py-1 kiseki-mono text-[10px] uppercase tracking-[0.14em] border transition-colors cursor-pointer ${
                    active
                      ? 'bg-white/[0.12] border-white/[0.24] text-[#F4F4F5]'
                      : done
                        ? 'bg-white/[0.05] border-white/[0.1] text-[#A78BFA]'
                        : 'bg-transparent border-white/[0.07] text-[#71717A]'
                  }`}
                >
                  <span>0{item.n}</span>
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Animated Step Content */}
        <div className="relative z-10 min-h-[260px] flex flex-col justify-center">
          <AnimatePresence mode="wait">
            {step === 1 && (
              <motion.div
                key="tp-step-1"
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                transition={{ duration: 0.24, ease: EASE }}
                className="flex flex-col gap-3"
              >
                <p className="kiseki-serif italic text-[26px] text-[#F4F4F5]">
                  What are you in the mood to watch?
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  {MEDIUM_OPTIONS.map((opt) => {
                    const active = medium === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setMedium(opt.id);
                          setStep(2);
                        }}
                        className={`rounded-[12px] border p-4 text-left transition-all cursor-pointer ${
                          active
                            ? 'bg-white/[0.11] border-[#A78BFA]/55 text-[#F4F4F5]'
                            : 'bg-[#0B0B0F] border-white/[0.09] hover:border-white/[0.22] text-[#E4E4E7]'
                        }`}
                      >
                        <span className="block text-[15px] font-semibold">{opt.label}</span>
                        <span className="block kiseki-mono text-[10px] uppercase tracking-[0.12em] text-[#9CA3AF] mt-1">
                          {opt.hint}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            )}

            {step === 2 && (
              <motion.div
                key="tp-step-2"
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                transition={{ duration: 0.24, ease: EASE }}
                className="flex flex-col gap-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="kiseki-serif italic text-[26px] text-[#F4F4F5]">
                    Choose tonight&apos;s atmosphere.
                  </p>
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="inline-flex items-center gap-1 text-[11px] text-[#9CA3AF] hover:text-[#F4F4F5] cursor-pointer"
                  >
                    <ArrowLeft className="h-3 w-3" />
                    Back
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {MOOD_STAMPS.map((item) => {
                    const active = mood === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setMood(item.id);
                          setStep(3);
                        }}
                        className={`rounded-[12px] border p-3.5 text-left transition-all cursor-pointer flex items-start gap-3 ${
                          active
                            ? 'bg-white/[0.11] border-white/[0.28]'
                            : 'bg-[#0B0B0F] border-white/[0.09] hover:border-white/[0.22]'
                        }`}
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full mt-1 shrink-0"
                          style={{ backgroundColor: item.accentHex }}
                          aria-hidden="true"
                        />
                        <span className="min-w-0">
                          <span className="block text-[13.5px] font-medium text-[#F4F4F5]">
                            {item.label}
                          </span>
                          <span className="block text-[11px] text-[#9CA3AF] mt-0.5 line-clamp-1">
                            {item.description}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            )}

            {step === 3 && (
              <motion.div
                key="tp-step-3"
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                transition={{ duration: 0.24, ease: EASE }}
                className="flex flex-col gap-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="kiseki-serif italic text-[26px] text-[#F4F4F5]">
                    How long is tonight&apos;s commitment?
                  </p>
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="inline-flex items-center gap-1 text-[11px] text-[#9CA3AF] hover:text-[#F4F4F5] cursor-pointer"
                  >
                    <ArrowLeft className="h-3 w-3" />
                    Back
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {COMMITMENT_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setCommitment(opt.id);
                        void runDiscovery(medium, mood, opt.id, []);
                      }}
                      className="rounded-[12px] border border-white/[0.1] bg-[#0B0B0F] hover:bg-white/[0.08] hover:border-[#A78BFA]/55 p-4 text-left transition-all cursor-pointer"
                    >
                      <span className="block text-[15px] font-semibold text-[#F4F4F5]">
                        {opt.label}
                      </span>
                      <span className="block kiseki-mono text-[10px] uppercase tracking-[0.12em] text-[#9CA3AF] mt-1">
                        {opt.hint}
                      </span>
                    </button>
                  ))}
                </div>
              </motion.div>
            )}

            {step === 4 && (
              <motion.div
                key="tp-step-4"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.28, ease: EASE }}
                className="flex flex-col gap-4"
              >
                {isLoading ? (
                  <div className="py-16 flex flex-col items-center justify-center gap-3 text-center">
                    <Loader2 className="h-6 w-6 animate-spin text-[#A78BFA]" />
                    <p className="kiseki-serif italic text-[24px] text-[#F4F4F5]">
                      Scanning live archive…
                    </p>
                    <p className="kiseki-mono text-[10px] uppercase tracking-[0.18em] text-[#9CA3AF]">
                      {medium} · {MOOD_MAP[mood].shortLabel} · {commitment}
                    </p>
                  </div>
                ) : error || !pick ? (
                  <div className="rounded-[12px] bg-[#0B0B0F] border border-white/[0.09] p-6 text-center flex flex-col items-center gap-3">
                    <Sparkles className="h-5 w-5 text-[#A78BFA]" strokeWidth={1.6} />
                    <p className="text-[13px] text-[#E4E4E7]">
                      {error || 'No recommendation found.'}
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2 mt-1">
                      <button
                        type="button"
                        onClick={() => setStep(1)}
                        className="rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.12] px-4 py-2 text-[12px] font-medium text-[#F4F4F5] cursor-pointer"
                      >
                        Change Filters
                      </button>
                      <button
                        type="button"
                        onClick={() => void runDiscovery(medium, mood, commitment, seenIds)}
                        className="rounded-full bg-[#F4F4F5] hover:bg-white text-[#08080A] px-4 py-2 text-[12px] font-semibold cursor-pointer"
                      >
                        Try Again
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-4">
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start">
                      <div className="sm:col-span-4 aspect-[2/3] max-w-[200px] w-full mx-auto sm:mx-0 rounded-[10px] overflow-hidden border border-white/[0.12] bg-[#101014]">
                        {pick.imageUrl ? (
                          <img
                            src={pick.imageUrl}
                            alt={pick.title}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="h-full w-full flex items-center justify-center p-4 text-center kiseki-serif italic text-xl text-[#9CA3AF]">
                            {pick.title}
                          </div>
                        )}
                      </div>

                      <div className="sm:col-span-8 flex flex-col gap-3 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 kiseki-mono text-[10px] uppercase tracking-[0.16em] text-[#9CA3AF]">
                          <span style={{ color: accentHex }}>{pick.kind}</span>
                          <span aria-hidden="true">·</span>
                          <span>{pick.year}</span>
                          <span aria-hidden="true">·</span>
                          <span>{pick.totalEpisodes} EPS</span>
                          {pick.rating > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#F4F4F5]">{pick.rating.toFixed(1)}</span>
                            </>
                          )}
                        </div>

                        <h3 className="text-2xl sm:text-[26px] font-semibold tracking-[-0.025em] leading-tight text-[#F4F4F5]">
                          {pick.title}
                        </h3>

                        <p className="text-[12.5px] leading-relaxed text-[#D4D4D8] line-clamp-4">
                          {pick.synopsis || pick.reflection}
                        </p>

                        {/* Inline action row */}
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => onPinShow(pick)}
                            disabled={isPinned}
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#F4F4F5] hover:bg-white text-[#08080A] px-4 py-2 text-[12px] font-semibold transition-colors cursor-pointer disabled:opacity-65"
                          >
                            <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                            {isPinned ? 'Pinned' : 'Pin to Board'}
                          </button>

                          <button
                            type="button"
                            onClick={() => onOpenTrailer(pick, pick.trailer)}
                            className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.14] text-[#F4F4F5] px-4 py-2 text-[12px] font-medium transition-colors cursor-pointer"
                          >
                            <Film className="h-3.5 w-3.5 text-[#A78BFA]" strokeWidth={1.6} />
                            Trailer
                          </button>

                          <button
                            type="button"
                            onClick={() => void runDiscovery(medium, mood, commitment, seenIds)}
                            className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.05] hover:bg-white/[0.12] border border-white/[0.1] text-[#E4E4E7] px-3.5 py-2 text-[12px] font-medium transition-colors cursor-pointer"
                          >
                            <RotateCw className="h-3.5 w-3.5" strokeWidth={1.6} />
                            Reroll
                          </button>
                        </div>

                        {/* Watch Now Launcher Strip (Reusing existing Stremio/custom helpers) */}
                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/[0.08]">
                          <a
                            href={stremioUrl}
                            onClick={() => onNotify(`Launching ${pick.title} in Stremio`)}
                            className="inline-flex items-center gap-1.5 rounded-[8px] bg-white/[0.09] hover:bg-white/[0.16] border border-white/[0.14] px-3 py-1.5 text-[11px] font-medium text-[#F4F4F5] transition-colors"
                          >
                            <Tv2 className="h-3 w-3 text-[#A78BFA]" strokeWidth={1.7} />
                            Watch Now · Stremio
                          </a>
                          <a
                            href={stremioWebUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-[8px] bg-white/[0.05] hover:bg-white/[0.12] border border-white/[0.1] px-3 py-1.5 text-[11px] font-medium text-[#D4D4D8] transition-colors"
                          >
                            <Globe className="h-3 w-3" strokeWidth={1.7} />
                            Stremio Web
                            <ExternalLink className="h-2.5 w-2.5 opacity-70" />
                          </a>
                          {customUrl && (
                            <a
                              href={customUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 rounded-[8px] bg-white/[0.05] hover:bg-white/[0.12] border border-white/[0.1] px-3 py-1.5 text-[11px] font-medium text-[#D4D4D8] transition-colors"
                            >
                              <ExternalLink className="h-3 w-3" strokeWidth={1.7} />
                              Custom Link
                            </a>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-white/[0.07]">
                      <button
                        type="button"
                        onClick={() => setStep(1)}
                        className="inline-flex items-center gap-1 text-[11px] text-[#9CA3AF] hover:text-[#F4F4F5] cursor-pointer"
                      >
                        <ArrowLeft className="h-3 w-3" />
                        Change Filters
                      </button>
                      <span className="kiseki-mono text-[9.5px] uppercase tracking-[0.14em] text-[#71717A]">
                        {pick.anilistId ? 'Live AniList' : 'Live TMDB'}
                      </span>
                    </div>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
}
