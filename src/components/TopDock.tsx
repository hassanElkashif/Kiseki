import { motion } from 'framer-motion';
import { Dices, Download, Plus, Search, Settings, Sparkles } from 'lucide-react';
import type { ShowEntry, ViewMode } from '../types';
import type { UnreadAlertItem } from '../utils/alerts';
import {
  formatActivityTooltip,
  formatCompactActivityLabel,
  type SyncActivity,
} from '../utils/backup';
import { NotificationBell } from './NotificationBell';

interface TopDockProps {
  activeView: ViewMode;
  onChangeView: (view: ViewMode) => void;
  onOpenGacha: () => void;
  onOpenTonightsPick: () => void;
  onOpenPin: () => void;
  onOpenSearch: () => void;
  onExportBackup: () => void;
  onOpenSettings: () => void;
  aniListUserName?: string | null;
  lastActivity: SyncActivity | null;
  nowMs: number;
  alerts: UnreadAlertItem[];
  onStepEpisode: (showId: string, delta: number) => void;
  onWatchNow: (show: ShowEntry) => void;
  onSelectShow: (showId: string) => void;
  onDismissAlert: (alertKey: string) => void;
  onMarkAllAlertsRead: () => void;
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
  onOpenTonightsPick,
  onOpenPin,
  onOpenSearch,
  onExportBackup,
  onOpenSettings,
  aniListUserName,
  lastActivity,
  nowMs,
  alerts,
  onStepEpisode,
  onWatchNow,
  onSelectShow,
  onDismissAlert,
  onMarkAllAlertsRead,
}: TopDockProps) {
  const activityLabel = formatCompactActivityLabel(lastActivity, nowMs);
  const activityTooltip = formatActivityTooltip(lastActivity, nowMs);
  const exportTitle = lastActivity
    ? `Export JSON Backup · ${activityTooltip}`
    : 'Export JSON Backup';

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
          className="kiseki-glass pointer-events-auto flex items-center justify-between gap-0.5 sm:gap-5 w-full max-w-[1160px] rounded-full px-1.5 sm:px-4 py-1.5 sm:py-2"
        >
        {/* Left: Minimal Brand Mark */}
        <button
          type="button"
          onClick={() => onChangeView('board')}
          aria-label="Kiseki home"
          className="hidden sm:flex items-center gap-2 pl-1.5 pr-1 py-1 text-left whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#A78BFA]/70 rounded-full group cursor-pointer"
        >
          <span
            className="block h-1.5 w-1.5 rounded-full bg-[#A78BFA] opacity-85 transition-opacity group-hover:opacity-100"
            aria-hidden="true"
          />
          <span className="text-[13px] font-semibold tracking-[0.2em] text-[#F4F4F5] uppercase">
            Kiseki
          </span>
          <span className="kiseki-mono text-[10px] tracking-[0.16em] text-[#9CA3AF]">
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
                className={`relative px-1.5 sm:px-3.5 py-1 sm:py-1.5 text-[10px] sm:text-[12px] font-medium tracking-tight rounded-full transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#A78BFA]/70 ${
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
        <div className="flex items-center gap-0.5 sm:gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenGacha}
            aria-label="Open Gacha backlog randomizer"
            title="Gacha Backlog Picker"
            className="flex items-center gap-1.5 p-1 sm:px-2.5 sm:py-1.5 rounded-full text-[12px] font-medium text-[#D4D4D8] hover:text-[#F4F4F5] hover:bg-white/[0.06] border border-transparent hover:border-white/[0.08] transition-all duration-200 ease-out whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#A78BFA]/70"
          >
            <Dices className="h-3.5 w-3.5 text-[#A78BFA]/85" strokeWidth={1.5} />
            <span className="hidden lg:inline">Gacha</span>
          </button>

          <button
            type="button"
            onClick={onOpenTonightsPick}
            aria-label="Open Tonight's Pick discovery"
            title="Tonight's Pick (No List Required)"
            className="flex items-center gap-1.5 p-1 sm:px-2.5 sm:py-1.5 rounded-full text-[12px] font-medium text-[#D4D4D8] hover:text-[#F4F4F5] hover:bg-white/[0.06] border border-transparent hover:border-white/[0.08] transition-all duration-200 ease-out whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#A78BFA]/70"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#A78BFA]/90" strokeWidth={1.5} />
            <span className="hidden xl:inline">Tonight&apos;s Pick</span>
          </button>

          <button
            type="button"
            onClick={onOpenPin}
            aria-label="Pin new entry to board"
            title="Pin Show or Note"
            className="flex items-center gap-1 p-1 sm:px-3.5 sm:py-1.5 rounded-full text-[12px] font-medium bg-white/[0.08] hover:bg-white/[0.14] text-[#F4F4F5] border border-white/[0.1] hover:border-white/[0.2] transition-all duration-200 ease-out whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#A78BFA]/70"
          >
            <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span className="hidden sm:inline">Pin</span>
          </button>

          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Search archive (Cmd+K)"
            title="Search Archive (⌘K)"
            className="flex items-center gap-2 p-1 sm:px-2.5 sm:py-1.5 rounded-full text-[11px] text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-white/[0.06] border border-white/[0.07] hover:border-white/[0.16] transition-all duration-200 ease-out whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#A78BFA]/70"
          >
            <Search className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span className="kiseki-mono text-[10px] tracking-[0.08em] hidden lg:inline">⌘K</span>
          </button>

          <NotificationBell
            alerts={alerts}
            onStepEpisode={onStepEpisode}
            onWatchNow={onWatchNow}
            onSelectShow={onSelectShow}
            onDismissAlert={onDismissAlert}
            onMarkAllRead={onMarkAllAlertsRead}
            onOpenRadar={() => onChangeView('radar')}
          />

          <span
            data-testid="header-sync-status"
            title={activityTooltip}
            aria-label={activityTooltip}
            className="hidden lg:inline-flex items-center gap-1.5 rounded-full bg-white/[0.025] border border-white/[0.06] px-2.5 py-1 kiseki-mono text-[9.5px] uppercase tracking-[0.11em] text-[#9CA3AF]/85 hover:text-[#D4D4D8] hover:border-white/[0.12] transition-colors whitespace-nowrap shrink-0 select-none"
          >
            <span
              className={`h-1 w-1 rounded-full ${
                lastActivity?.kind === 'synced' ? 'bg-[#A78BFA]' : 'bg-[#71717A]'
              }`}
              aria-hidden="true"
            />
            {activityLabel}
          </span>

          <button
            type="button"
            onClick={onExportBackup}
            aria-label="Export JSON Backup"
            title={exportTitle}
            className="flex items-center justify-center p-1 sm:p-2 rounded-full text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-white/[0.06] border border-white/[0.07] hover:border-white/[0.16] transition-all duration-200 ease-out shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#A78BFA]/70"
          >
            <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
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
            className="relative flex items-center justify-center p-1 sm:p-2 rounded-full text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-white/[0.06] border border-white/[0.07] hover:border-white/[0.16] transition-all duration-200 ease-out shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#A78BFA]/70"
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
