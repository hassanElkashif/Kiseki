import { motion } from 'framer-motion';
import { Dices, Plus, Search, Settings } from 'lucide-react';
import type { ViewMode } from '../types';

interface TopDockProps {
  activeView: ViewMode;
  onChangeView: (view: ViewMode) => void;
  onOpenGacha: () => void;
  onOpenPin: () => void;
  onOpenSearch: () => void;
  onOpenSettings: () => void;
  aniListUserName?: string | null;
}

const NAV_ITEMS: { id: ViewMode; label: string }[] = [
  { id: 'board', label: 'Board' },
  { id: 'watching', label: 'Watching' },
  { id: 'radar', label: 'Radar' },
  { id: 'soul', label: 'Soul' },
];

export function TopDock({
  activeView,
  onChangeView,
  onOpenGacha,
  onOpenPin,
  onOpenSearch,
  onOpenSettings,
  aniListUserName,
}: TopDockProps) {
  return (
    <>
      <div
        className="pointer-events-none fixed inset-x-0 top-0 h-28 z-20"
        style={{
          background:
            'linear-gradient(to bottom, #08080A 0%, rgba(8,8,10,0.88) 36%, rgba(8,8,10,0.38) 70%, transparent 100%)',
        }}
        aria-hidden="true"
      />
      <header className="fixed top-4 inset-x-0 z-30 flex justify-center px-2 sm:px-6 pointer-events-none">
        <nav
          aria-label="Primary navigation"
          className="kiseki-glass pointer-events-auto flex items-center justify-between gap-1 sm:gap-5 w-full max-w-[1160px] rounded-full px-2 sm:px-4 py-1.5 sm:py-2"
        >
        {/* Left: Minimal Brand Mark */}
        <button
          type="button"
          onClick={() => onChangeView('board')}
          aria-label="Kiseki home"
          className="flex items-center gap-1.5 sm:gap-2 px-1.5 py-1.5 sm:pl-1.5 sm:pr-1 sm:py-1 text-left whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#A78BFA]/70 rounded-full group cursor-pointer"
        >
          <span
            className="block h-1.5 w-1.5 rounded-full bg-[#A78BFA] opacity-85 transition-opacity group-hover:opacity-100"
            aria-hidden="true"
          />
          <span className="hidden sm:inline text-[13px] font-semibold tracking-[0.2em] text-[#F4F4F5] uppercase">
            Kiseki
          </span>
          <span className="kiseki-mono text-[10px] tracking-[0.16em] text-[#9CA3AF] hidden sm:inline">
            軌跡
          </span>
        </button>

        {/* Center: Pill View Switcher */}
        <div
          role="tablist"
          aria-label="Workspace views"
          className="flex items-center rounded-full bg-white/[0.03] border border-white/[0.07] p-0.5 shrink-0"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                role="tab"
                type="button"
                aria-selected={isActive}
                onClick={() => onChangeView(item.id)}
                className={`relative px-2 sm:px-3.5 py-1 sm:py-1.5 text-[10.5px] sm:text-[12px] font-medium tracking-tight rounded-full transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#A78BFA]/70 ${
                  isActive ? 'text-[#F4F4F5]' : 'text-[#9CA3AF] hover:text-[#F4F4F5]'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="kiseki-active-nav-pill"
                    transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute inset-0 rounded-full bg-white/[0.09] backdrop-blur-md border border-white/[0.11] border-t-white/[0.22] shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Right: Actions */}
        <div className="flex items-center gap-0.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenGacha}
            aria-label="Open Gacha backlog randomizer"
            className="flex items-center gap-1.5 p-1.5 sm:px-3 sm:py-1.5 rounded-full text-[12px] font-medium text-[#D4D4D8] hover:text-[#F4F4F5] hover:bg-white/[0.06] border border-transparent hover:border-white/[0.08] transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#A78BFA]/70"
          >
            <Dices className="h-3.5 w-3.5 text-[#A78BFA]/85" strokeWidth={1.5} />
            <span className="hidden md:inline">Gacha</span>
          </button>

          <button
            type="button"
            onClick={onOpenPin}
            aria-label="Pin new entry to board"
            className="flex items-center gap-1 p-1.5 sm:px-3.5 sm:py-1.5 rounded-full text-[12px] font-medium bg-white/[0.08] hover:bg-white/[0.13] text-[#F4F4F5] border border-white/[0.1] transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#A78BFA]/70"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span className="hidden sm:inline">Pin</span>
          </button>

          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Search archive (Cmd+K)"
            className="flex items-center gap-2 p-1.5 sm:px-2.5 sm:py-1.5 rounded-full text-[11px] text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-white/[0.06] border border-white/[0.07] transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#A78BFA]/70"
          >
            <Search className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span className="kiseki-mono text-[10px] tracking-[0.08em] hidden lg:inline">⌘K</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Launcher and Sync Settings"
            title={
              aniListUserName
                ? `Settings · AniList synced (@${aniListUserName})`
                : 'Launcher & Sync Settings'
            }
            className="relative flex items-center justify-center p-1.5 sm:p-2 rounded-full text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-white/[0.06] border border-white/[0.07] transition-all shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#A78BFA]/70"
          >
            <Settings className="h-3.5 w-3.5" strokeWidth={1.5} />
            {aniListUserName && (
              <span
                className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-[#A78BFA]"
                aria-hidden="true"
              />
            )}
          </button>
        </div>
        </nav>
      </header>
    </>
  );
}
