import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bell, CheckCheck, Play, Plus, X } from 'lucide-react';
import type { ShowEntry } from '../types';
import type { UnreadAlertItem } from '../utils/alerts';
import { ArtworkFrame } from './ArtworkFrame';

interface NotificationBellProps {
  alerts: UnreadAlertItem[];
  onStepEpisode: (showId: string, delta: number) => void;
  onWatchNow: (show: ShowEntry) => void;
  onSelectShow: (showId: string) => void;
  onDismissAlert: (alertKey: string) => void;
  onMarkAllRead: () => void;
  onOpenRadar: () => void;
}

const EASE = [0.22, 1, 0.36, 1] as const;

export function NotificationBell({
  alerts,
  onStepEpisode,
  onWatchNow,
  onSelectShow,
  onDismissAlert,
  onMarkAllRead,
  onOpenRadar,
}: NotificationBellProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsOpen(false);
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [isOpen]);

  const unreadCount = alerts.length;
  const badgeLabel = unreadCount > 9 ? '9+' : String(unreadCount);

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={
          unreadCount > 0
            ? `Release alerts (${unreadCount} unread)`
            : 'Release alerts'
        }
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        title={
          unreadCount > 0
            ? `${unreadCount} new episode${unreadCount === 1 ? '' : 's'} available`
            : 'Release Alerts'
        }
        className={`relative flex items-center justify-center p-1 sm:p-2 rounded-full border transition-all duration-200 ease-out shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#A78BFA]/70 ${
          isOpen
            ? 'text-[#F4F4F5] bg-white/[0.1] border-white/[0.2]'
            : 'text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-white/[0.06] border-white/[0.07] hover:border-white/[0.16]'
        }`}
      >
        <Bell className="h-3.5 w-3.5" strokeWidth={1.5} />
        {unreadCount > 0 && (
          <span
            data-testid="alerts-badge"
            className="absolute -top-1 -right-1 min-w-[13px] h-[13px] px-0.5 sm:min-w-[16px] sm:h-4 sm:px-1 rounded-full bg-[#A78BFA] text-[#08080A] text-[8px] sm:text-[9.5px] font-bold leading-none flex items-center justify-center ring-[1.5px] sm:ring-2 ring-[#08080A]"
          >
            {badgeLabel}
          </span>
        )}
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            role="dialog"
            aria-label="Release alerts dropdown"
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.98 }}
            transition={{ duration: 0.2, ease: EASE }}
            className="fixed top-[68px] inset-x-3 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2.5 sm:w-[376px] max-h-[72vh] flex flex-col rounded-[16px] overflow-hidden z-50 bg-[#0D0D12]/94 backdrop-blur-2xl border border-white/[0.12] shadow-[0_24px_64px_-12px_rgba(0,0,0,0.92),inset_0_1px_0_rgba(255,255,255,0.08)]"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/[0.08]">
              <div className="flex items-center gap-2 min-w-0">
                <span className="kiseki-mono text-[10px] uppercase tracking-[0.18em] text-[#E4E4E7]">
                  Release Alerts
                </span>
                {unreadCount > 0 && (
                  <span className="kiseki-mono text-[9.5px] uppercase tracking-[0.1em] px-1.5 py-0.5 rounded-full bg-[#A78BFA]/18 text-[#C4B5FD] border border-[#A78BFA]/30">
                    {unreadCount} new
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={onMarkAllRead}
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-medium text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-white/[0.07] transition-colors cursor-pointer"
                  >
                    <CheckCheck className="h-3 w-3" strokeWidth={1.7} />
                    Mark all read
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="Close release alerts"
                  className="h-6 w-6 rounded-full flex items-center justify-center text-[#9CA3AF] hover:text-[#F4F4F5] hover:bg-white/[0.08] transition-colors cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={1.6} />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto divide-y divide-white/[0.06]">
              {unreadCount === 0 ? (
                <div className="px-5 py-10 text-center flex flex-col items-center gap-2.5">
                  <Bell className="h-5 w-5 text-[#71717A]" strokeWidth={1.4} />
                  <p className="kiseki-serif italic text-xl text-[#E4E4E7]">
                    All caught up.
                  </p>
                  <p className="text-[11.5px] text-[#9CA3AF] max-w-[30ch]">
                    Newly aired episodes for your watching and live backlog shows will appear here.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setIsOpen(false);
                      onOpenRadar();
                    }}
                    className="mt-1 rounded-full border border-white/[0.12] hover:border-[#A78BFA]/45 px-3.5 py-1 kiseki-mono text-[10px] uppercase tracking-[0.14em] text-[#D4D4D8] hover:text-[#F4F4F5] transition-colors cursor-pointer"
                  >
                    Open Radar
                  </button>
                </div>
              ) : (
                alerts.map((alert) => {
                  const epLabel = `EP ${String(alert.episodeNumber).padStart(2, '0')} is out`;
                  return (
                    <div
                      key={alert.key}
                      className="group p-3.5 flex items-start gap-3 hover:bg-white/[0.03] transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setIsOpen(false);
                          onSelectShow(alert.show.id);
                        }}
                        aria-label={`Open dossier for ${alert.show.title}`}
                        className="relative h-16 w-11 shrink-0 rounded-[5px] overflow-hidden border border-white/[0.08] cursor-pointer"
                      >
                        <ArtworkFrame
                          show={alert.show}
                          compact
                          className="h-full w-full"
                          imageClassName="transition-transform duration-300 ease-out group-hover:scale-[1.04]"
                        />
                      </button>

                      <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => {
                                setIsOpen(false);
                                onSelectShow(alert.show.id);
                              }}
                              className="text-left w-full cursor-pointer"
                            >
                              <p className="text-[13px] font-semibold tracking-[-0.01em] text-[#F4F4F5] hover:text-[#A78BFA] transition-colors truncate">
                                {alert.show.title}
                              </p>
                            </button>
                            <p className="kiseki-mono text-[10px] uppercase tracking-[0.1em] text-[#C4B5FD] mt-0.5 truncate">
                              {epLabel}
                              <span className="text-[#9CA3AF]"> · {alert.airedAgoLabel}</span>
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => onDismissAlert(alert.key)}
                            aria-label={`Dismiss alert for ${alert.show.title} episode ${alert.episodeNumber}`}
                            title="Dismiss"
                            className="h-6 w-6 shrink-0 rounded-full flex items-center justify-center text-[#71717A] hover:text-[#F4F4F5] hover:bg-white/[0.08] transition-colors cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" strokeWidth={1.6} />
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5 pt-0.5">
                          <button
                            type="button"
                            onClick={() => onStepEpisode(alert.show.id, 1)}
                            aria-label={`Add one episode to ${alert.show.title}`}
                            className="inline-flex items-center gap-1 rounded-[5px] bg-white/[0.08] hover:bg-[#A78BFA]/28 border border-white/[0.1] hover:border-[#A78BFA]/45 px-2.5 py-1 kiseki-mono text-[10px] uppercase tracking-[0.08em] text-[#F4F4F5] transition-all duration-200 ease-out cursor-pointer active:scale-95 whitespace-nowrap"
                          >
                            <Plus className="h-3 w-3" strokeWidth={2} />
                            1 EP
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setIsOpen(false);
                              onWatchNow(alert.show);
                            }}
                            aria-label={`Watch now ${alert.show.title}`}
                            className="inline-flex items-center gap-1 rounded-[5px] bg-[#F4F4F5] hover:bg-white px-2.5 py-1 text-[11px] font-semibold text-[#08080A] transition-all duration-200 ease-out cursor-pointer active:scale-95 whitespace-nowrap"
                          >
                            <Play className="h-2.5 w-2.5 fill-current" strokeWidth={1.6} />
                            Watch Now
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
