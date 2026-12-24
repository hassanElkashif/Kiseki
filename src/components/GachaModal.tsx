import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowUpRight, Dices, Play, RotateCw, X } from 'lucide-react';
import { MOOD_MAP, MOOD_STAMPS } from '../data/seed';
import type { MoodStampId, ShowEntry } from '../types';
import { formatEpisodeReadout, pickGachaShow } from '../utils/archive';
import { ArtworkFrame } from './ArtworkFrame';

interface GachaModalProps {
  shows: ShowEntry[];
  onClose: () => void;
  onSelectShow: (showId: string) => void;
  onStartWatching: (showId: string) => void;
}

export function GachaModal({
  shows,
  onClose,
  onSelectShow,
  onStartWatching,
}: GachaModalProps) {
  const [selectedMood, setSelectedMood] = useState<MoodStampId | 'all'>('all');
  const [flipped, setFlipped] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState<ShowEntry | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSpin = () => {
    if (spinning) return;
    setSpinning(true);
    setFlipped(false);

    window.setTimeout(() => {
      const picked = pickGachaShow(shows, selectedMood, undefined, result?.id);
      setResult(picked);
      setFlipped(true);
      setSpinning(false);
    }, 320);
  };

  const activeMoodAccent =
    selectedMood === 'all' ? '#A78BFA' : MOOD_MAP[selectedMood].accentHex;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gacha-modal-title"
    >
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="absolute inset-0 bg-[#050507]/84 backdrop-blur-md"
      />

      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10, scale: 0.985 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        className="kiseki-glass relative z-10 w-full max-w-[560px] rounded-[26px] p-6 sm:p-7 flex flex-col gap-6 overflow-hidden"
      >
        <div
          className="absolute -top-24 left-1/2 -translate-x-1/2 h-56 w-80 rounded-full blur-3xl pointer-events-none opacity-22 transition-colors duration-500"
          style={{ backgroundColor: activeMoodAccent }}
          aria-hidden="true"
        />

        <div className="relative z-10 flex items-start justify-between gap-3">
          <div>
            <p className="kiseki-mono text-[10px] uppercase tracking-[0.22em] text-[#71717A]">
              Backlog Randomizer · 偶然の選択
            </p>
            <h2
              id="gacha-modal-title"
              className="text-2xl font-semibold tracking-[-0.025em] text-[#F4F4F5] mt-1"
            >
              Cinema{' '}
              <span className="kiseki-serif italic font-normal" style={{ color: activeMoodAccent }}>
                Gacha
              </span>
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Gacha randomizer"
            className="h-8 w-8 rounded-full hover:bg-white/[0.08] flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>

        {/* Mood Selector */}
        <div className="relative z-10 flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => {
              setSelectedMood('all');
              setFlipped(false);
            }}
            className={`rounded-full px-3 py-1.5 text-[11px] font-medium border transition-colors cursor-pointer ${
              selectedMood === 'all'
                ? 'bg-[#F4F4F5] text-[#08080A] border-[#F4F4F5]'
                : 'bg-[#0B0B0F] text-[#8B8B96] border-white/[0.08] hover:text-[#E4E4E7]'
            }`}
          >
            Any Mood
          </button>

          {MOOD_STAMPS.map((m) => {
            const active = selectedMood === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setSelectedMood(m.id);
                  setFlipped(false);
                }}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-medium border transition-colors cursor-pointer ${
                  active
                    ? 'bg-white/[0.12] border-white/[0.24] text-[#F4F4F5]'
                    : 'bg-[#0B0B0F] border-white/[0.08] text-[#8B8B96] hover:text-[#E4E4E7]'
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

        {/* Animated 3D Flip Card Stage */}
        <div className="relative z-10 kiseki-perspective w-full max-w-[300px] mx-auto h-[340px]">
          <motion.div
            animate={{ rotateY: flipped ? 180 : 0 }}
            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
            className="kiseki-preserve-3d relative h-full w-full"
          >
            {/* Front face (Unrevealed) */}
            <div className="kiseki-backface-hidden absolute inset-0 rounded-[22px] bg-[#0B0B0F] border border-white/[0.1] flex flex-col items-center justify-center p-6 text-center overflow-hidden">
              <div
                className="h-28 w-28 rounded-full mb-5 kiseki-orb-breathe"
                style={{
                  background: `radial-gradient(circle at 35% 32%, rgba(255,255,255,0.2) 0%, ${activeMoodAccent}55 35%, rgba(8,8,10,0.94) 82%)`,
                  boxShadow: `0 0 38px ${activeMoodAccent}22`,
                  border: '1px solid rgba(255,255,255,0.1)',
                }}
              />
              <p className="kiseki-serif italic text-[26px] text-[#F4F4F5] leading-snug">
                {spinning ? 'Drawing frame…' : 'Ready when you are.'}
              </p>
              <p className="kiseki-mono text-[10px] uppercase tracking-[0.2em] text-[#71717A] mt-2">
                {selectedMood === 'all' ? 'Unwatched Archive' : MOOD_MAP[selectedMood].label}
              </p>
            </div>

            {/* Back face (Revealed Show) */}
            <div className="kiseki-backface-hidden kiseki-rotate-y-180 absolute inset-0 rounded-[22px] bg-[#101014] border border-white/[0.14] overflow-hidden flex flex-col">
              {result ? (
                <>
                  <div className="relative h-full w-full">
                    <ArtworkFrame show={result} className="h-full w-full" />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#08080A]/95 via-[#08080A]/40 to-[#08080A]/25" />

                    <div className="absolute top-3.5 inset-x-4 flex items-center justify-between kiseki-mono text-[10px] uppercase tracking-[0.16em] text-[#E4E4E7]/85">
                      <span>{MOOD_MAP[result.mood].shortLabel}</span>
                      <span>{formatEpisodeReadout(result.episodesWatched, result.totalEpisodes)}</span>
                    </div>

                    <div className="absolute bottom-4 inset-x-4 flex flex-col gap-2">
                      <p className="kiseki-mono text-[10px] tracking-[0.14em] text-[#A78BFA]">
                        {result.originalTitle}
                      </p>
                      <h3 className="text-[20px] font-semibold tracking-[-0.02em] text-[#F4F4F5] leading-tight">
                        {result.title}
                      </h3>
                      <p className="kiseki-serif italic text-[15px] text-[#D4D4D8] line-clamp-2">
                        “{result.quote}”
                      </p>
                    </div>
                  </div>
                </>
              ) : (
                <div className="h-full w-full flex items-center justify-center p-6 text-center">
                  <p className="kiseki-serif italic text-xl text-[#A1A1AA]">
                    No unwatched shows found in this mood.
                  </p>
                </div>
              )}
            </div>
          </motion.div>
        </div>

        {/* Controls */}
        <div className="relative z-10 flex items-center justify-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={handleSpin}
            disabled={spinning}
            className="inline-flex items-center gap-2 rounded-full bg-[#F4F4F5] hover:bg-white text-[#08080A] px-6 py-2.5 text-[12px] font-semibold transition-all cursor-pointer active:scale-95 disabled:opacity-60"
          >
            {flipped ? (
              <RotateCw className="h-3.5 w-3.5" strokeWidth={2} />
            ) : (
              <Dices className="h-3.5 w-3.5" strokeWidth={2} />
            )}
            {flipped ? 'Spin Again' : 'Spin Backlog'}
          </button>

          {flipped && result && (
            <>
              <button
                type="button"
                onClick={() => {
                  onStartWatching(result.id);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.08] hover:bg-[#A78BFA]/25 border border-white/[0.12] px-4 py-2.5 text-[12px] font-medium text-[#F4F4F5] transition-colors cursor-pointer"
              >
                <Play className="h-3.5 w-3.5" strokeWidth={1.5} />
                +1 EP
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSelectShow(result.id);
                }}
                className="inline-flex items-center gap-1 rounded-full bg-white/[0.04] hover:bg-white/[0.1] border border-white/[0.1] px-4 py-2.5 text-[12px] font-medium text-[#D4D4D8] transition-colors cursor-pointer"
              >
                Dossier
                <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.5} />
              </button>
            </>
          )}
        </div>
      </motion.div>
    </div>
  );
}
