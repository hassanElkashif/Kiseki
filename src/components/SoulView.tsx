import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUpRight, Clock, Dices, Flame, Layers, Sparkles } from 'lucide-react';
import { MOOD_MAP } from '../data/seed';
import type { ShowEntry } from '../types';
import {
  calculateMoodDNA,
  calculateStats,
  formatIndex,
  getSoulAuraPalette,
} from '../utils/archive';
import { ArtworkFrame } from './ArtworkFrame';
import { SoulCardModal } from './SoulCardModal';
import { TasteClashPanel } from './TasteClashPanel';

interface SoulViewProps {
  shows: ShowEntry[];
  favoriteHeroId: string;
  pinnedQuoteShowId: string;
  streakDays: number;
  onSelectShow: (showId: string) => void;
  onOpenBoard: () => void;
  onOpenGacha: () => void;
  onNotify: (msg: string) => void;
}

const EASE = [0.22, 1, 0.36, 1] as const;

export function SoulView({
  shows,
  favoriteHeroId,
  pinnedQuoteShowId,
  streakDays,
  onSelectShow,
  onOpenBoard,
  onOpenGacha,
  onNotify,
}: SoulViewProps) {
  const [subTab, setSubTab] = useState<'soul' | 'clash'>('soul');
  const [isSoulCardOpen, setIsSoulCardOpen] = useState(false);

  const stats = useMemo(() => calculateStats(shows, streakDays), [shows, streakDays]);
  const moodDna = useMemo(() => calculateMoodDNA(shows), [shows]);
  const aura = useMemo(() => getSoulAuraPalette(shows), [shows]);

  const heroShow = useMemo(
    () => shows.find((s) => s.id === favoriteHeroId) || shows[0],
    [shows, favoriteHeroId]
  );

  const quoteShow = useMemo(
    () => shows.find((s) => s.id === pinnedQuoteShowId) || heroShow,
    [shows, pinnedQuoteShowId, heroShow]
  );

  const featuredRecent = useMemo(
    () => shows.filter((s) => s.id !== heroShow?.id).slice(0, 2),
    [shows, heroShow]
  );

  const gachaPreview = useMemo(
    () => shows.find((s) => s.status !== 'completed') || shows[0],
    [shows]
  );

  const yearStr = heroShow ? String(heroShow.year) : '2026';
  const yearTop = yearStr.slice(0, 2);
  const yearBottom = yearStr.slice(2, 4);
  const heroAccent = heroShow
    ? heroShow.accentColor || MOOD_MAP[heroShow.mood].accentHex
    : aura.primary;

  return (
    <section
      aria-label="Soul aura profile bento"
      className="mx-auto w-full max-w-[1240px] px-4 sm:px-6 lg:px-8 pt-22 pb-14"
    >
      {/* Top Bar: Segmented Toggle ("My Soul" | "Taste Clash") + Generate Soul Card Action */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div
          role="tablist"
          aria-label="Soul workspace mode"
          className="inline-flex items-center rounded-full bg-[#101014] border border-white/[0.08] p-1"
        >
          {(
            [
              { id: 'soul', label: 'My Soul' },
              { id: 'clash', label: 'Taste Clash' },
            ] as const
          ).map((tab) => {
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSubTab(tab.id)}
                className={`relative px-4 py-1.5 rounded-full text-[12px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active ? 'text-[#F4F4F5]' : 'text-[#9CA3AF] hover:text-[#E4E4E7]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="kiseki-soul-subtab-pill"
                    transition={{ duration: 0.28, ease: EASE }}
                    className="absolute inset-0 rounded-full bg-white/[0.11] border border-white/[0.16]"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setIsSoulCardOpen(true)}
          className="inline-flex items-center gap-2 rounded-full bg-[#F4F4F5] hover:bg-white text-[#08080A] px-4 py-2 text-[12px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Sparkles className="h-3.5 w-3.5" strokeWidth={2} />
          Generate Soul Card
        </button>
      </div>

      {subTab === 'clash' ? (
        <TasteClashPanel onNotify={onNotify} />
      ) : !heroShow ? (
        <div className="kiseki-bento rounded-[10px] p-10 sm:p-16 text-center flex flex-col items-center gap-4">
          <p className="kiseki-mono text-[10px] uppercase tracking-[0.22em] text-[#9CA3AF]">
            Empty Archive · 00
          </p>
          <p className="kiseki-serif italic text-3xl text-[#F4F4F5]">
            Generate a Soul Card from any AniList profile or 3 favorite picks.
          </p>
          <button
            type="button"
            onClick={() => setIsSoulCardOpen(true)}
            className="mt-2 inline-flex items-center gap-2 rounded-full bg-[#F4F4F5] hover:bg-white text-[#08080A] px-5 py-2.5 text-[12px] font-semibold transition-colors cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" strokeWidth={2} />
            Generate Soul Card
          </button>
        </div>
      ) : (
      /* Asymmetric Dark Editorial Bento Grid */
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
        {/* LEFT COLUMN (3 cols) */}
        <div className="lg:col-span-3 flex flex-col gap-3.5">
          {/* Top Left: Editorial Identity Tile */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: EASE }}
            className="kiseki-bento rounded-[8px] p-5 flex flex-col justify-between min-h-[224px]"
          >
            <div className="flex items-center gap-2">
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: aura.primary }}
                aria-hidden="true"
              />
              <span className="kiseki-mono text-[10px] uppercase tracking-[0.22em] text-[#9CA3AF]">
                Kiseki · 軌跡
              </span>
            </div>

            <div className="mt-6">
              <h1 className="text-[28px] leading-[1.08] font-medium tracking-[-0.03em] text-[#F4F4F5]">
                Stories
                <br />
                that linger
                <br />
                <span
                  className="kiseki-serif italic font-normal text-[35px] leading-none"
                  style={{ color: aura.primary }}
                >
                  quietly.
                </span>
              </h1>
              <p className="text-[12px] leading-relaxed text-[#9CA3AF] mt-4">
                A personal archive tuned to {aura.dominantMoodLabel.toLowerCase()} frames and late-night quiet.
              </p>
            </div>
          </motion.div>

          {/* Mid Left: Mood DNA Breakdown Tile */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.06, ease: EASE }}
            className="kiseki-bento rounded-[8px] p-5 flex-1 flex flex-col justify-between relative overflow-hidden min-h-[268px]"
          >
            <div
              className="absolute -bottom-16 -left-10 h-44 w-72 rounded-full blur-3xl pointer-events-none opacity-25"
              style={{ backgroundColor: aura.secondary }}
              aria-hidden="true"
            />
            <div className="relative z-10">
              <div className="flex items-center gap-2 mb-5">
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: aura.primary }}
                  aria-hidden="true"
                />
                <span className="text-[13px] font-medium text-[#E4E4E7]">Mood DNA</span>
              </div>

              <div className="flex flex-col gap-4">
                {moodDna.map((item) => (
                  <div key={item.id} className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] text-[#E4E4E7] truncate">{item.label}</span>
                      <span className="kiseki-mono text-[10px] text-[#9CA3AF] shrink-0">
                        {item.percentage}%
                      </span>
                    </div>
                    <div className="h-[2px] w-full rounded-full bg-white/[0.07] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                        style={{
                          width: `${Math.max(item.percentage, item.count > 0 ? 6 : 0)}%`,
                          backgroundColor: item.accentHex,
                          opacity: 0.88,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        </div>

        {/* CENTER COLUMN (6 cols): #1 All-Time Hero Tile with seamless edge-vignette bleed */}
        <motion.button
          type="button"
          onClick={() => onSelectShow(heroShow.id)}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.04, ease: EASE }}
          aria-label={`Open #1 all-time dossier: ${heroShow.title}`}
          className="lg:col-span-6 group relative overflow-hidden rounded-[10px] border border-white/[0.08] bg-[#0D0D11] min-h-[430px] lg:min-h-[506px] text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A78BFA]/70"
        >
          {/* Hero artwork gently scaled & softly blended into dark plate */}
          <ArtworkFrame
            show={heroShow}
            className="absolute inset-0 h-full w-full opacity-92"
            imageClassName="scale-[1.03] group-hover:scale-[1.06] transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
          />

          {/* Soft ambient mood wash */}
          <div
            className="absolute inset-0 pointer-events-none opacity-45 group-hover:opacity-70 transition-opacity duration-700 z-10"
            style={{
              background: `radial-gradient(ellipse 68% 58% at 50% 44%, ${heroAccent}36 0%, transparent 64%)`,
            }}
            aria-hidden="true"
          />

          {/* Multi-edge vignette melting poster seamlessly into the #0D0D11 dark card */}
          <div
            className="absolute inset-0 pointer-events-none z-10"
            style={{
              background:
                'radial-gradient(ellipse 76% 74% at 50% 46%, rgba(13,13,17,0.02) 34%, rgba(13,13,17,0.68) 76%, #0D0D11 100%), linear-gradient(to bottom, rgba(13,13,17,0.72) 0%, transparent 24%, transparent 56%, rgba(13,13,17,0.92) 86%, #0D0D11 100%), linear-gradient(to right, #0D0D11 0%, transparent 18%, transparent 82%, #0D0D11 100%)',
            }}
            aria-hidden="true"
          />

          {/* Top Bar inside Hero */}
          <div className="absolute top-5 inset-x-6 flex items-start justify-between z-20">
            <div className="flex items-center gap-2">
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: aura.primary }}
                aria-hidden="true"
              />
              <span className="kiseki-mono text-[10px] uppercase tracking-[0.22em] text-[#F4F4F5]/90">
                #1 All-Time
              </span>
            </div>
            <div
              className="text-right font-light leading-[0.9] tracking-[-0.04em] text-[28px] sm:text-[32px] tabular-nums"
              style={{ color: aura.primary }}
            >
              <div>{yearTop}</div>
              <div>{yearBottom}</div>
            </div>
          </div>

          {/* Lower Third: Ghosted Japanese title strictly behind tracked hero title */}
          <div className="absolute bottom-7 inset-x-6 z-20 text-center flex flex-col items-center">
            <span
              aria-hidden="true"
              className="kiseki-serif italic text-[42px] sm:text-[60px] leading-none text-white/[0.08] whitespace-nowrap select-none pointer-events-none -mb-7 sm:-mb-9 tracking-[0.06em]"
            >
              {heroShow.originalTitle}
            </span>
            <h2 className="relative text-[24px] sm:text-[32px] font-medium tracking-[0.22em] uppercase text-[#F4F4F5] leading-tight">
              {heroShow.title.split(':')[0]}
            </h2>
            <p className="relative kiseki-mono text-[10px] uppercase tracking-[0.24em] text-[#9CA3AF] mt-2.5">
              {heroShow.studio} · {heroShow.kind} · {heroShow.rating.toFixed(1)}
            </p>
          </div>
        </motion.button>

        {/* RIGHT COLUMN (3 cols) */}
        <div className="lg:col-span-3 flex flex-col gap-3.5">
          {/* Top Right: Enlarged Vivid Breathing Multi-Layer Mesh Soul Aura */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.08, ease: EASE }}
            className="kiseki-bento rounded-[8px] p-5 relative overflow-hidden min-h-[244px] flex flex-col justify-between"
          >
            {/* Rich, enlarged breathing multi-layer mesh gradient anchoring the tile */}
            <div
              className="absolute inset-0 pointer-events-none overflow-hidden"
              aria-hidden="true"
            >
              <div
                className="kiseki-aura-a absolute -top-12 -right-12 h-64 w-64 rounded-full blur-[50px]"
                style={{
                  background: `radial-gradient(circle, ${aura.primary}AA 0%, rgba(109, 74, 185, 0.52) 44%, transparent 74%)`,
                }}
              />
              <div
                className="kiseki-aura-b absolute -bottom-16 -right-4 h-60 w-60 rounded-full blur-[52px]"
                style={{
                  background: `radial-gradient(circle, rgba(99, 102, 241, 0.72) 0%, rgba(67, 83, 168, 0.34) 50%, transparent 76%)`,
                }}
              />
              <div
                className="kiseki-aura-c absolute top-6 right-8 h-52 w-52 rounded-full blur-[42px]"
                style={{
                  background: `radial-gradient(circle, ${aura.secondary}99 0%, rgba(167, 139, 250, 0.38) 48%, transparent 74%)`,
                }}
              />
              <div
                className="kiseki-aura-b absolute -top-6 left-4 h-44 w-44 rounded-full blur-[48px]"
                style={{
                  background: `radial-gradient(circle, rgba(139, 157, 232, 0.38) 0%, transparent 72%)`,
                }}
              />
              {/* Soft inner legibility scrim along left edge */}
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'linear-gradient(95deg, rgba(16,16,20,0.72) 0%, rgba(16,16,20,0.28) 54%, transparent 100%)',
                }}
              />
            </div>

            <div className="relative z-10 max-w-[156px]">
              <h3 className="text-[20px] leading-[1.12] font-medium tracking-[-0.02em] text-[#F4F4F5]">
                Soul Aura
              </h3>
              <p
                className="kiseki-mono text-[11px] uppercase tracking-[0.16em] mt-1"
                style={{ color: aura.primary }}
              >
                {stats.streakDays}D Streak
              </p>
              <div className="w-10 h-[1px] bg-white/[0.18] my-3.5" />
            </div>

            <ul className="relative z-10 flex flex-col gap-1.5 text-[11.5px] text-[#D4D4D8]">
              <li className="text-[#F4F4F5] font-medium">{aura.dominantMoodLabel}</li>
              <li className="text-[#D4D4D8]/85">{stats.completedCount} Completed</li>
              <li className="text-[#D4D4D8]/85">{stats.watchingCount} In Rotation</li>
              <li className="text-[#D4D4D8]/85">{stats.plannedCount} Backlog</li>
            </ul>
          </motion.div>

          {/* Mid Right: Two Stacked Featured Show Cards */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.12, ease: EASE }}
            className="kiseki-bento rounded-[8px] p-5 flex-1 flex flex-col justify-between gap-3"
          >
            <div className="flex items-center gap-2">
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: aura.primary }}
                aria-hidden="true"
              />
              <span className="text-[13px] font-medium text-[#E4E4E7]">Pinned Frames</span>
            </div>

            <div className="flex flex-col gap-2.5 flex-1 justify-center">
              {featuredRecent.map((show) => (
                <button
                  key={show.id}
                  type="button"
                  onClick={() => onSelectShow(show.id)}
                  className="group relative h-[76px] w-full rounded-[6px] overflow-hidden border border-white/[0.07] text-left cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#A78BFA]/70"
                >
                  <ArtworkFrame
                    show={show}
                    preferBanner
                    className="h-full w-full"
                    imageClassName="group-hover:scale-[1.04]"
                  />
                  <div
                    className="absolute inset-0 bg-gradient-to-r from-[#08080A]/92 via-[#08080A]/68 to-transparent"
                    aria-hidden="true"
                  />
                  <div className="absolute inset-y-0 left-0 right-2 p-3 flex flex-col justify-center">
                    <span className="text-[12px] font-semibold tracking-[-0.01em] text-[#F4F4F5] truncate">
                      {show.title}
                    </span>
                    <span className="kiseki-mono text-[10px] text-[#9CA3AF] mt-0.5 truncate">
                      {show.kind} · {show.year}
                    </span>
                  </div>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onOpenBoard}
              className="flex items-center justify-between pt-1 text-[12px] text-[#9CA3AF] hover:text-[#F4F4F5] transition-colors cursor-pointer"
            >
              <span>View All Shows</span>
              <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>
          </motion.div>
        </div>

        {/* BOTTOM ROW */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.14, ease: EASE }}
          className="lg:col-span-4 kiseki-bento rounded-[8px] p-5 flex items-stretch justify-between gap-4 relative overflow-hidden"
        >
          <div className="flex flex-col justify-between gap-5 min-w-0">
            <div className="flex items-start gap-3.5">
              <span
                className="kiseki-serif text-5xl leading-[0.8] select-none shrink-0"
                style={{ color: aura.primary, opacity: 0.72 }}
                aria-hidden="true"
              >
                “
              </span>
              <p className="kiseki-serif italic text-[20px] sm:text-[22px] leading-[1.28] text-[#F4F4F5]">
                {quoteShow?.quote}
              </p>
            </div>

            <button
              type="button"
              onClick={() => quoteShow && onSelectShow(quoteShow.id)}
              className="flex items-center gap-3 text-left group cursor-pointer"
            >
              <div className="h-8 w-8 rounded-full overflow-hidden border border-white/[0.12] shrink-0">
                {quoteShow && <ArtworkFrame show={quoteShow} compact className="h-full w-full" />}
              </div>
              <div className="min-w-0">
                <p className="text-[12px] font-medium text-[#F4F4F5] group-hover:text-[#A78BFA] transition-colors truncate">
                  {quoteShow?.title}
                </p>
                <p className="kiseki-mono text-[10px] uppercase tracking-[0.14em] text-[#9CA3AF]">
                  Pinned Line · {quoteShow?.originalTitle}
                </p>
              </div>
            </button>
          </div>

          <div className="hidden sm:flex flex-col items-center justify-between border border-white/[0.09] rounded-full px-2.5 py-4 kiseki-mono text-[10px] text-[#9CA3AF] shrink-0">
            <span>—</span>
            <span className="tracking-widest">20</span>
            <span className="tracking-widest">26</span>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.17, ease: EASE }}
          className="lg:col-span-5 kiseki-bento rounded-[8px] px-4 sm:px-6 py-5 flex items-center relative overflow-hidden"
        >
          <div
            className="absolute inset-x-10 -bottom-12 h-24 rounded-full blur-2xl pointer-events-none opacity-28"
            style={{ backgroundColor: aura.primary }}
            aria-hidden="true"
          />

          <div className="relative z-10 grid grid-cols-3 w-full divide-x divide-white/[0.09]">
            <div className="flex flex-col items-center justify-center text-center px-2 gap-1.5">
              <Layers className="h-4 w-4 text-[#9CA3AF] mb-1" strokeWidth={1.5} />
              <span className="kiseki-mono text-2xl sm:text-[28px] font-medium tracking-tight text-[#F4F4F5]">
                {formatIndex(stats.totalLogged)}
              </span>
              <span className="kiseki-mono text-[10px] uppercase tracking-[0.14em] text-[#9CA3AF]">
                Logged
              </span>
            </div>

            <div className="flex flex-col items-center justify-center text-center px-2 gap-1.5">
              <Flame className="h-4 w-4 text-[#9CA3AF] mb-1" strokeWidth={1.5} />
              <span className="kiseki-mono text-2xl sm:text-[28px] font-medium tracking-tight text-[#F4F4F5]">
                {stats.streakDays}d
              </span>
              <span className="kiseki-mono text-[10px] uppercase tracking-[0.14em] text-[#9CA3AF]">
                Streak
              </span>
            </div>

            <div className="flex flex-col items-center justify-center text-center px-2 gap-1.5">
              <Clock className="h-4 w-4 text-[#9CA3AF] mb-1" strokeWidth={1.5} />
              <span className="kiseki-mono text-2xl sm:text-[28px] font-medium tracking-tight text-[#F4F4F5]">
                {stats.hoursWatched}h
              </span>
              <span className="kiseki-mono text-[10px] uppercase tracking-[0.14em] text-[#9CA3AF]">
                Watched
              </span>
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.2, ease: EASE }}
          className="lg:col-span-3 group relative rounded-[8px] border border-white/[0.09] bg-[#101014] p-5 flex flex-col justify-between min-h-[144px] overflow-hidden"
        >
          {gachaPreview && (
            <>
              <ArtworkFrame
                show={gachaPreview}
                preferBanner
                className="absolute inset-0 h-full w-full"
                imageClassName="group-hover:scale-[1.04]"
              />
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  background:
                    'linear-gradient(108deg, rgba(10,10,14,0.92) 0%, rgba(10,10,14,0.74) 56%, rgba(10,10,14,0.34) 100%)',
                }}
                aria-hidden="true"
              />
            </>
          )}

          <div className="relative z-10 max-w-[190px]">
            <p className="text-[20px] leading-[1.14] font-medium tracking-[-0.02em] text-[#F4F4F5]">
              Pick tonight’s{' '}
              <span
                className="kiseki-serif italic font-normal text-[24px]"
                style={{ color: aura.primary }}
              >
                reel.
              </span>
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenGacha}
            className="relative z-10 inline-flex items-center gap-2 rounded-full bg-black/45 hover:bg-white/[0.14] backdrop-blur-md border border-white/[0.16] border-t-white/[0.24] shadow-[inset_0_1px_0_rgba(255,255,255,0.16)] px-4 py-2 text-[11px] font-medium text-[#F4F4F5] transition-colors whitespace-nowrap shrink-0 cursor-pointer w-fit mt-4"
          >
            <Dices className="h-3.5 w-3.5 text-[#A78BFA]" strokeWidth={1.5} />
            Spin Gacha
          </button>
        </motion.div>
      </div>
      )}

      <AnimatePresence>
        {isSoulCardOpen && (
          <SoulCardModal
            key="soul-card-modal"
            shows={shows}
            onClose={() => setIsSoulCardOpen(false)}
            onNotify={onNotify}
          />
        )}
      </AnimatePresence>
    </section>
  );
}
