import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Check,
  Copy,
  Download,
  Loader2,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import type { ShowEntry } from '../types';
import { fetchAniListUserCollection } from '../utils/anilist';
import { downloadCanvasAsPng, renderSoulCardCanvas } from '../utils/canvasCards';
import {
  QUICK_PICK_PRESETS,
  buildSoulCardDataFromAniList,
  buildSoulCardDataFromPicks,
  buildSoulCardDataFromShows,
  formatSoulCardShareText,
  type SoulCardData,
} from '../utils/soulCard';

type SoulCardSource = 'library' | 'anilist' | 'picks';

interface SoulCardModalProps {
  shows: ShowEntry[];
  onClose: () => void;
  onNotify: (msg: string) => void;
}

const EASE = [0.22, 1, 0.36, 1] as const;

export function SoulCardModal({ shows, onClose, onNotify }: SoulCardModalProps) {
  const [source, setSource] = useState<SoulCardSource>(
    shows.length > 0 ? 'library' : 'anilist'
  );
  const [ownerName, setOwnerName] = useState('My Archive');
  const [aniListHandle, setAniListHandle] = useState('');
  const [aniListCard, setAniListCard] = useState<SoulCardData | null>(null);
  const [aniListLoading, setAniListLoading] = useState(false);
  const [aniListError, setAniListError] = useState<string | null>(null);

  const [selectedPickIds, setSelectedPickIds] = useState<string[]>(() =>
    QUICK_PICK_PRESETS.slice(0, 3).map((p) => p.id)
  );

  const [isRendering, setIsRendering] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [copied, setCopied] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const activeCardData: SoulCardData | null = useMemo(() => {
    if (source === 'library') {
      if (shows.length === 0) return null;
      return buildSoulCardDataFromShows(shows, ownerName.trim() || 'My Archive');
    }
    if (source === 'anilist') {
      return aniListCard;
    }
    const chosen = QUICK_PICK_PRESETS.filter((p) => selectedPickIds.includes(p.id));
    if (chosen.length === 0) return null;
    return buildSoulCardDataFromPicks(chosen);
  }, [source, shows, ownerName, aniListCard, selectedPickIds]);

  useEffect(() => {
    if (!activeCardData || !canvasRef.current) return;
    let cancelled = false;
    setIsRendering(true);

    void renderSoulCardCanvas(canvasRef.current, activeCardData).finally(() => {
      if (!cancelled) setIsRendering(false);
    });

    return () => {
      cancelled = true;
    };
  }, [activeCardData]);

  const handleLoadAniList = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = aniListHandle.trim().replace(/^@/, '');
    if (!cleaned) {
      setAniListError('Enter a public AniList username.');
      return;
    }
    setAniListLoading(true);
    setAniListError(null);

    const res = await fetchAniListUserCollection(cleaned);
    setAniListLoading(false);

    if (!res.ok) {
      setAniListError(res.message);
      setAniListCard(null);
      return;
    }

    setAniListCard(buildSoulCardDataFromAniList(res.userName, res.entries));
  };

  const toggleQuickPick = (id: string) => {
    setSelectedPickIds((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((item) => item !== id) : prev;
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), id];
      }
      return [...prev, id];
    });
  };

  const handleDownloadPng = async () => {
    if (!canvasRef.current || !activeCardData || isDownloading) return;
    setIsDownloading(true);
    const slug = activeCardData.ownerLabel
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'archive';
    const ok = await downloadCanvasAsPng(canvasRef.current, `kiseki-soul-${slug}.png`);
    setIsDownloading(false);
    if (ok) {
      onNotify('Soul Card PNG saved');
    } else {
      onNotify('Could not export PNG in this browser');
    }
  };

  const handleCopyShareText = async () => {
    if (!activeCardData) return;
    const text = formatSoulCardShareText(activeCardData);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      onNotify('Share text copied');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify('Clipboard unavailable');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="soul-card-modal-title"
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
        className="kiseki-glass relative z-10 w-full max-w-[920px] max-h-[92vh] overflow-y-auto rounded-[20px] p-5 sm:p-7 grid grid-cols-1 lg:grid-cols-12 gap-6"
      >
        {/* Left: Controls & Source Switcher */}
        <div className="lg:col-span-6 flex flex-col justify-between gap-5 min-w-0">
          <div className="flex flex-col gap-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="kiseki-mono text-[10px] uppercase tracking-[0.22em] text-[#9CA3AF]">
                  Editorial Export · 1080 × 1350
                </p>
                <h2
                  id="soul-card-modal-title"
                  className="text-2xl font-semibold tracking-[-0.025em] text-[#F4F4F5] mt-1"
                >
                  Generate{' '}
                  <span className="kiseki-serif italic font-normal text-[#A78BFA]">
                    Soul Card
                  </span>
                </h2>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close Soul Card generator"
                className="h-8 w-8 rounded-full hover:bg-white/[0.08] flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors cursor-pointer lg:hidden"
              >
                <X className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </div>

            {/* Source Switcher */}
            <div
              role="tablist"
              aria-label="Soul Card data source"
              className="flex flex-wrap items-center gap-1 rounded-[12px] bg-[#0B0B0F] border border-white/[0.08] p-1"
            >
              {(
                [
                  { id: 'library', label: 'My Library' },
                  { id: 'anilist', label: 'AniList User' },
                  { id: 'picks', label: 'Pick 3 Shows' },
                ] as const
              ).map((tab) => {
                const active = source === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSource(tab.id)}
                    className={`flex-1 min-w-[96px] rounded-[8px] px-2.5 py-2 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-white/[0.12] text-[#F4F4F5]'
                        : 'text-[#9CA3AF] hover:text-[#E4E4E7]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Source-specific input */}
            {source === 'library' && (
              <div className="flex flex-col gap-3">
                {shows.length === 0 ? (
                  <div className="rounded-[10px] border border-dashed border-white/[0.12] bg-[#0B0B0F]/70 p-4 text-[12px] text-[#9CA3AF]">
                    Your archive is empty. Switch to{' '}
                    <button
                      type="button"
                      onClick={() => setSource('anilist')}
                      className="text-[#A78BFA] hover:underline cursor-pointer"
                    >
                      AniList User
                    </button>{' '}
                    or{' '}
                    <button
                      type="button"
                      onClick={() => setSource('picks')}
                      className="text-[#A78BFA] hover:underline cursor-pointer"
                    >
                      Pick 3 Shows
                    </button>{' '}
                    to generate a card immediately.
                  </div>
                ) : (
                  <>
                    <label
                      htmlFor="soul-card-owner-name"
                      className="kiseki-mono text-[10px] uppercase tracking-[0.16em] text-[#9CA3AF]"
                    >
                      Card Label / Handle
                    </label>
                    <input
                      id="soul-card-owner-name"
                      type="text"
                      maxLength={28}
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                      placeholder="Your name or @handle"
                      className="w-full rounded-[8px] bg-[#0B0B0F] border border-white/[0.1] px-3.5 py-2.5 text-[13px] text-[#F4F4F5] placeholder:text-[#71717A] focus:outline-none focus:border-[#A78BFA]/60"
                    />
                    <p className="text-[11.5px] text-[#9CA3AF] leading-relaxed">
                      Built locally from {shows.length} archived titles. Images load with
                      CORS-safe fallbacks so PNG export never fails.
                    </p>
                  </>
                )}
              </div>
            )}

            {source === 'anilist' && (
              <form onSubmit={handleLoadAniList} className="flex flex-col gap-3">
                <label
                  htmlFor="soul-card-anilist-input"
                  className="kiseki-mono text-[10px] uppercase tracking-[0.16em] text-[#9CA3AF]"
                >
                  Public AniList Username
                </label>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1 min-w-0">
                    <User
                      className="h-3.5 w-3.5 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      strokeWidth={1.6}
                    />
                    <input
                      id="soul-card-anilist-input"
                      type="text"
                      value={aniListHandle}
                      onChange={(e) => setAniListHandle(e.target.value)}
                      placeholder="public_username"
                      className="w-full rounded-[8px] bg-[#0B0B0F] border border-white/[0.1] pl-9 pr-3 py-2.5 text-[13px] text-[#F4F4F5] placeholder:text-[#71717A] focus:outline-none focus:border-[#A78BFA]/60"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={aniListLoading}
                    className="rounded-[8px] bg-[#F4F4F5] hover:bg-white text-[#08080A] px-4 py-2.5 text-[12px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    {aniListLoading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      'Fetch'
                    )}
                  </button>
                </div>
                {aniListError && (
                  <p role="alert" className="text-[11.5px] text-[#F87171]">
                    {aniListError}
                  </p>
                )}
                {aniListCard && (
                  <p className="kiseki-mono text-[10px] uppercase tracking-[0.14em] text-[#A78BFA]">
                    Loaded {aniListCard.totalShows} entries for {aniListCard.ownerLabel}
                  </p>
                )}
              </form>
            )}

            {source === 'picks' && (
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="kiseki-mono text-[10px] uppercase tracking-[0.16em] text-[#9CA3AF]">
                    Pick up to 3 favorites
                  </span>
                  <span className="kiseki-mono text-[10px] text-[#A78BFA]">
                    {selectedPickIds.length} / 3
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-[250px] overflow-y-auto pr-1">
                  {QUICK_PICK_PRESETS.map((preset) => {
                    const active = selectedPickIds.includes(preset.id);
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleQuickPick(preset.id)}
                        className={`flex items-center justify-between gap-2 rounded-[8px] border px-3 py-2 text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-white/[0.11] border-[#A78BFA]/60 text-[#F4F4F5]'
                            : 'bg-[#0B0B0F] border-white/[0.08] text-[#A1A1AA] hover:text-[#F4F4F5] hover:border-white/[0.18]'
                        }`}
                      >
                        <span className="min-w-0">
                          <span className="block text-[11.5px] font-medium truncate">
                            {preset.title}
                          </span>
                          <span className="block kiseki-mono text-[9.5px] text-[#71717A] uppercase">
                            {preset.kind} · {preset.year}
                          </span>
                        </span>
                        <span
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{
                            backgroundColor: active ? preset.accentHex : 'rgba(255,255,255,0.12)',
                          }}
                          aria-hidden="true"
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Roast Preview */}
            {activeCardData && (
              <div className="rounded-[10px] bg-[#0B0B0F] border border-white/[0.08] p-3.5">
                <p className="kiseki-mono text-[9.5px] uppercase tracking-[0.18em] text-[#9CA3AF] mb-1.5">
                  Client-Side Roast
                </p>
                <p className="kiseki-serif italic text-[20px] leading-snug text-[#F4F4F5]">
                  “{activeCardData.roastLine}”
                </p>
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-white/[0.08]">
            <button
              type="button"
              onClick={() => void handleDownloadPng()}
              disabled={!activeCardData || isRendering || isDownloading}
              className="flex-1 min-w-[160px] inline-flex items-center justify-center gap-2 rounded-full bg-[#F4F4F5] hover:bg-white text-[#08080A] px-5 py-2.5 text-[12px] font-semibold transition-all cursor-pointer disabled:opacity-50"
            >
              {isDownloading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" strokeWidth={2} />
              )}
              Download PNG
            </button>

            <button
              type="button"
              onClick={() => void handleCopyShareText()}
              disabled={!activeCardData}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.14] text-[#F4F4F5] px-4 py-2.5 text-[12px] font-medium transition-colors cursor-pointer disabled:opacity-50"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-[#A78BFA]" strokeWidth={2} />
              ) : (
                <Copy className="h-3.5 w-3.5" strokeWidth={1.6} />
              )}
              {copied ? 'Copied' : 'Copy Share Text'}
            </button>
          </div>
        </div>

        {/* Right: Live 1080x1350 Canvas Preview */}
        <div className="lg:col-span-6 flex flex-col items-center justify-center gap-3 relative">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Soul Card generator"
            className="hidden lg:flex h-8 w-8 rounded-full hover:bg-white/[0.08] items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors cursor-pointer absolute -top-2 -right-2 z-10"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>

          <div className="relative w-full max-w-[360px] aspect-[4/5] rounded-[12px] overflow-hidden border border-white/[0.12] bg-[#08080A] shadow-[0_24px_60px_-20px_rgba(0,0,0,0.85)]">
            {activeCardData ? (
              <>
                <canvas
                  ref={canvasRef}
                  data-testid="soul-card-canvas"
                  className="h-full w-full block"
                />
                {isRendering && (
                  <div className="absolute inset-0 bg-[#08080A]/65 backdrop-blur-sm flex items-center justify-center">
                    <span className="kiseki-mono text-[10px] uppercase tracking-[0.2em] text-[#E4E4E7] inline-flex items-center gap-2">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#A78BFA]" />
                      Rendering card…
                    </span>
                  </div>
                )}
              </>
            ) : (
              <div className="h-full w-full flex flex-col items-center justify-center p-8 text-center gap-3">
                <Sparkles className="h-6 w-6 text-[#A78BFA]/80" strokeWidth={1.5} />
                <p className="kiseki-serif italic text-[24px] text-[#E4E4E7]">
                  Your canvas is waiting.
                </p>
                <p className="text-[12px] text-[#9CA3AF]">
                  Enter a public AniList username or switch to Pick 3 Shows.
                </p>
              </div>
            )}
          </div>
          <p className="kiseki-mono text-[9.5px] uppercase tracking-[0.18em] text-[#71717A]">
            1080 × 1350 PNG · Zero Upload
          </p>
        </div>
      </motion.div>
    </div>
  );
}
