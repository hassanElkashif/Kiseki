import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Download, Loader2, Swords } from 'lucide-react';
import { fetchAniListUserCollection } from '../utils/anilist';
import { downloadCanvasAsPng, renderTasteClashCanvas } from '../utils/canvasCards';
import { computeTasteClash, type TasteClashResult } from '../utils/tasteClash';

interface TasteClashPanelProps {
  onNotify: (msg: string) => void;
}

const EASE = [0.22, 1, 0.36, 1] as const;

export function TasteClashPanel({ onNotify }: TasteClashPanelProps) {
  const [userA, setUserA] = useState('');
  const [userB, setUserB] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TasteClashResult | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!result || !canvasRef.current) return;
    void renderTasteClashCanvas(canvasRef.current, result);
  }, [result]);

  const handleCompare = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanA = userA.trim().replace(/^@/, '');
    const cleanB = userB.trim().replace(/^@/, '');

    if (!cleanA || !cleanB) {
      setError('Enter two public AniList usernames to compare.');
      return;
    }
    if (cleanA.toLowerCase() === cleanB.toLowerCase()) {
      setError('Enter two different AniList usernames.');
      return;
    }

    setIsLoading(true);
    setError(null);

    const [resA, resB] = await Promise.all([
      fetchAniListUserCollection(cleanA),
      fetchAniListUserCollection(cleanB),
    ]);

    setIsLoading(false);

    if (!resA.ok) {
      setError(resA.message);
      return;
    }
    if (!resB.ok) {
      setError(resB.message);
      return;
    }

    setResult(computeTasteClash(resA.userName, resA.entries, resB.userName, resB.entries));
  };

  const handleDownloadPng = async () => {
    if (!result || !canvasRef.current || isDownloading) return;
    setIsDownloading(true);
    await renderTasteClashCanvas(canvasRef.current, result);
    const slugA = result.userA.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const slugB = result.userB.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const ok = await downloadCanvasAsPng(
      canvasRef.current,
      `kiseki-clash-${slugA}-vs-${slugB}.png`
    );
    setIsDownloading(false);
    if (ok) {
      onNotify('Clash PNG saved');
    } else {
      onNotify('Could not export Clash PNG');
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Input Card */}
      <motion.form
        onSubmit={handleCompare}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: EASE }}
        className="kiseki-bento rounded-[10px] p-5 sm:p-7 flex flex-col gap-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <p className="kiseki-mono text-[10px] uppercase tracking-[0.22em] text-[#9CA3AF]">
              Public AniList Comparison · 相性診断
            </p>
            <h2 className="text-2xl sm:text-[28px] font-semibold tracking-[-0.025em] text-[#F4F4F5] mt-1">
              Taste{' '}
              <span className="kiseki-serif italic font-normal text-[#A78BFA]">
                Clash
              </span>
            </h2>
          </div>
          <p className="text-[12px] text-[#9CA3AF] max-w-[38ch]">
            Paste two public AniList usernames to inspect overlap, score wars, and dominant moods.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-5 flex flex-col gap-1.5">
            <label
              htmlFor="clash-user-a"
              className="kiseki-mono text-[10px] uppercase tracking-[0.16em] text-[#9CA3AF]"
            >
              User A
            </label>
            <input
              id="clash-user-a"
              type="text"
              value={userA}
              onChange={(e) => setUserA(e.target.value)}
              placeholder="first_username"
              className="w-full rounded-[8px] bg-[#0B0B0F] border border-white/[0.1] px-3.5 py-2.5 text-[13px] text-[#F4F4F5] placeholder:text-[#71717A] focus:outline-none focus:border-[#A78BFA]/60"
            />
          </div>

          <div className="hidden sm:flex sm:col-span-1 items-center justify-center pb-2.5">
            <span className="kiseki-serif italic text-xl text-[#71717A]">vs</span>
          </div>

          <div className="sm:col-span-4 flex flex-col gap-1.5">
            <label
              htmlFor="clash-user-b"
              className="kiseki-mono text-[10px] uppercase tracking-[0.16em] text-[#9CA3AF]"
            >
              User B
            </label>
            <input
              id="clash-user-b"
              type="text"
              value={userB}
              onChange={(e) => setUserB(e.target.value)}
              placeholder="second_username"
              className="w-full rounded-[8px] bg-[#0B0B0F] border border-white/[0.1] px-3.5 py-2.5 text-[13px] text-[#F4F4F5] placeholder:text-[#71717A] focus:outline-none focus:border-[#A78BFA]/60"
            />
          </div>

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={isLoading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-[8px] bg-[#F4F4F5] hover:bg-white text-[#08080A] px-4 py-2.5 text-[12px] font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              {isLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Swords className="h-3.5 w-3.5" strokeWidth={1.9} />
              )}
              Clash
            </button>
          </div>
        </div>

        {error && (
          <p role="alert" className="text-[12px] text-[#F87171]">
            {error}
          </p>
        )}
      </motion.form>

      {/* Results View */}
      {result && (
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.38, ease: EASE }}
          className="grid grid-cols-1 lg:grid-cols-12 gap-3.5"
        >
          {/* Left 8 cols: Metrics, Moods, Favorites & Disagreements */}
          <div className="lg:col-span-8 flex flex-col gap-3.5">
            {/* Hero Compatibility Card */}
            <div className="kiseki-bento rounded-[10px] p-6 sm:p-7 relative overflow-hidden">
              <div
                className="absolute inset-0 pointer-events-none opacity-25"
                style={{
                  background: `radial-gradient(ellipse 60% 70% at 15% 20%, ${result.moodA.accentHex}55 0%, transparent 65%), radial-gradient(ellipse 60% 70% at 85% 80%, ${result.moodB.accentHex}55 0%, transparent 65%)`,
                }}
                aria-hidden="true"
              />

              <div className="relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <p className="kiseki-mono text-[10px] uppercase tracking-[0.2em] text-[#9CA3AF]">
                    @{result.userA} vs @{result.userB} · {result.sharedCount} Shared
                  </p>
                  <div className="flex items-baseline gap-3 mt-1">
                    <span className="kiseki-serif italic text-[68px] sm:text-[84px] leading-none text-[#F4F4F5]">
                      {result.compatibility}%
                    </span>
                    <span className="kiseki-mono text-[10px] uppercase tracking-[0.18em] text-[#9CA3AF]">
                      Compatible
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void handleDownloadPng()}
                  disabled={isDownloading}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-[#F4F4F5] hover:bg-white text-[#08080A] px-5 py-2.5 text-[12px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                >
                  {isDownloading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" strokeWidth={2} />
                  )}
                  Download Clash PNG
                </button>
              </div>

              <div className="relative z-10 h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden mt-5">
                <div
                  className="h-full rounded-full transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
                  style={{
                    width: `${result.compatibility}%`,
                    background: `linear-gradient(90deg, ${result.moodA.accentHex}, ${result.moodB.accentHex})`,
                  }}
                />
              </div>

              <p className="relative z-10 kiseki-serif italic text-[22px] sm:text-[26px] leading-snug text-[#F4F4F5] mt-5">
                “{result.verdict}”
              </p>
            </div>

            {/* Dominant Mood Comparison */}
            <div className="kiseki-bento rounded-[10px] p-5 grid grid-cols-1 sm:grid-cols-2 gap-5">
              {[
                { name: result.userA, summary: result.moodA, count: result.totalA },
                { name: result.userB, summary: result.moodB, count: result.totalB },
              ].map((side) => (
                <div key={side.name} className="flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold text-[#F4F4F5] truncate">
                      @{side.name}
                    </span>
                    <span className="kiseki-mono text-[9.5px] uppercase tracking-[0.14em] text-[#9CA3AF]">
                      {side.count} titles
                    </span>
                  </div>
                  <p
                    className="kiseki-serif italic text-[24px] leading-none"
                    style={{ color: side.summary.accentHex }}
                  >
                    {side.summary.label}
                  </p>
                  <div className="flex flex-col gap-1.5 mt-1">
                    {side.summary.distribution.slice(0, 3).map((m) => (
                      <div key={m.id} className="flex items-center gap-2">
                        <span className="w-16 text-[10.5px] text-[#A1A1AA] truncate">
                          {m.label}
                        </span>
                        <div className="flex-1 h-[3px] rounded-full bg-white/[0.08] overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.max(m.percentage, 6)}%`,
                              backgroundColor: m.accentHex,
                            }}
                          />
                        </div>
                        <span className="kiseki-mono text-[9.5px] text-[#9CA3AF] w-8 text-right">
                          {m.percentage}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* Shared Favorites & Disagreements */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div className="kiseki-bento rounded-[10px] p-5 flex flex-col gap-3">
                <p className="kiseki-mono text-[10px] uppercase tracking-[0.18em] text-[#9CA3AF]">
                  Shared Favorites
                </p>
                {result.sharedFavorites.length === 0 ? (
                  <p className="text-[12px] text-[#71717A] italic">
                    No mutually high-rated favorites yet.
                  </p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {result.sharedFavorites.slice(0, 5).map((fav) => (
                      <div
                        key={fav.mediaId}
                        className="flex items-center justify-between gap-2 rounded-[6px] bg-[#0B0B0F] border border-white/[0.06] px-3 py-2"
                      >
                        <span className="text-[12px] text-[#F4F4F5] truncate">
                          {fav.title}
                        </span>
                        <span className="kiseki-mono text-[10px] text-[#A78BFA] shrink-0">
                          {fav.scoreA > 0 ? fav.scoreA.toFixed(1) : '—'} ·{' '}
                          {fav.scoreB > 0 ? fav.scoreB.toFixed(1) : '—'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="kiseki-bento rounded-[10px] p-5 flex flex-col gap-3">
                <p className="kiseki-mono text-[10px] uppercase tracking-[0.18em] text-[#9CA3AF]">
                  Biggest Disagreements
                </p>
                {result.biggestDisagreements.length === 0 ? (
                  <p className="text-[12px] text-[#71717A] italic">
                    No major rating wars found.
                  </p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {result.biggestDisagreements.slice(0, 5).map((item) => (
                      <div
                        key={item.mediaId}
                        className="flex items-center justify-between gap-2 rounded-[6px] bg-[#0B0B0F] border border-white/[0.06] px-3 py-2"
                      >
                        <span className="text-[12px] text-[#F4F4F5] truncate">
                          {item.title}
                        </span>
                        <span className="kiseki-mono text-[10px] text-[#E4E4E7] shrink-0">
                          {item.scoreA.toFixed(1)} vs {item.scoreB.toFixed(1)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right 4 cols: Live Shareable Canvas Card Preview */}
          <div className="lg:col-span-4 kiseki-bento rounded-[10px] p-4 flex flex-col items-center justify-center gap-3">
            <div className="w-full max-w-[300px] aspect-[4/5] rounded-[10px] overflow-hidden border border-white/[0.1] bg-[#08080A]">
              <canvas
                ref={canvasRef}
                data-testid="taste-clash-canvas"
                className="h-full w-full block"
              />
            </div>
            <p className="kiseki-mono text-[9.5px] uppercase tracking-[0.16em] text-[#71717A]">
              Shareable 1080 × 1350 Card
            </p>
          </div>
        </motion.div>
      )}
    </div>
  );
}
