import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Bell,
  CalendarPlus,
  CheckCircle2,
  Database,
  Download,
  ExternalLink,
  Link2,
  LogOut,
  Settings,
  X,
} from 'lucide-react';
import type { AniListAuthState, DefaultWatchAction, KisekiSettings, ShowEntry } from '../types';
import {
  getBrowserNotificationPermission,
  type BrowserNotificationPermission,
} from '../utils/alerts';
import {
  buildAniListOAuthUrl,
  generateOAuthState,
  getEffectiveAniListClientId,
  saveOAuthState,
} from '../utils/anilistAuth';
import {
  buildCustomWatchUrl,
  SUPPORTED_REGIONS,
} from '../utils/settings';

interface SettingsModalProps {
  settings: KisekiSettings;
  sampleShow: ShowEntry | undefined;
  aniListAuth: AniListAuthState | null;
  onSaveSettings: (next: KisekiSettings) => void;
  onDisconnectAniList: () => void;
  onExportIcs: () => void;
  onOpenDataBackup?: () => void;
  onNotify: (msg: string) => void;
  onClose: () => void;
}

const EASE = [0.22, 1, 0.36, 1] as const;

const WATCH_ACTION_OPTIONS: { id: DefaultWatchAction; label: string; desc: string }[] = [
  { id: 'ask', label: 'Ask every time', desc: 'Open the Watch Now action bar' },
  { id: 'stremio', label: 'Stremio', desc: 'Launch stremio:/// detail or search link' },
  { id: 'custom', label: 'Custom URL', desc: 'Expand your saved URL template' },
  { id: 'official', label: 'Official Link', desc: 'Open TMDB regional watch page' },
];

export function SettingsModal({
  settings,
  sampleShow,
  aniListAuth,
  onSaveSettings,
  onDisconnectAniList,
  onExportIcs,
  onOpenDataBackup,
  onNotify,
  onClose,
}: SettingsModalProps) {
  const [draft, setDraft] = useState<KisekiSettings>(settings);
  const [savedFlag, setSavedFlag] = useState(false);
  const [permission, setPermission] = useState<BrowserNotificationPermission>(() =>
    getBrowserNotificationPermission()
  );

  const permissionBadge: { label: string; dotClass: string; textClass: string } =
    permission === 'granted'
      ? {
          label: 'Enabled',
          dotClass: 'bg-emerald-400',
          textClass: 'text-emerald-300',
        }
      : permission === 'denied'
        ? {
            label: 'Blocked in browser settings',
            dotClass: 'bg-rose-400',
            textClass: 'text-rose-300',
          }
        : permission === 'unsupported'
          ? {
              label: 'Unsupported',
              dotClass: 'bg-[#71717A]',
              textClass: 'text-[#9CA3AF]',
            }
          : {
              label: 'Not enabled',
              dotClass: 'bg-[#A78BFA]/70',
              textClass: 'text-[#A1A1AA]',
            };

  const persistToggle = (
    patch: Partial<Pick<KisekiSettings, 'autoBackupEnabled' | 'desktopNotificationsEnabled'>>
  ) => {
    const next: KisekiSettings = {
      ...draft,
      ...patch,
      customUrlTemplate: draft.customUrlTemplate.trim(),
      anilistClientId: draft.anilistClientId.trim(),
    };
    setDraft(next);
    onSaveSettings(next);
  };

  const handleToggleDesktopNotifications = async () => {
    const nextEnabled = !draft.desktopNotificationsEnabled;
    if (!nextEnabled) {
      persistToggle({ desktopNotificationsEnabled: false });
      return;
    }

    const currentPerm = getBrowserNotificationPermission();
    setPermission(currentPerm);

    if (currentPerm === 'unsupported') {
      persistToggle({ desktopNotificationsEnabled: false });
      onNotify('Browser notifications are not supported here.');
      return;
    }

    if (currentPerm === 'granted') {
      persistToggle({ desktopNotificationsEnabled: true });
      return;
    }

    if (currentPerm === 'denied') {
      persistToggle({ desktopNotificationsEnabled: false });
      onNotify('Notifications are blocked in your browser settings.');
      return;
    }

    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result === 'granted') {
        persistToggle({ desktopNotificationsEnabled: true });
        onNotify('Desktop notifications enabled');
      } else {
        persistToggle({ desktopNotificationsEnabled: false });
        onNotify('Notification permission was not granted.');
      }
    } catch {
      setPermission(getBrowserNotificationPermission());
      persistToggle({ desktopNotificationsEnabled: false });
    }
  };

  const handleSendTestNotification = async () => {
    let currentPerm = getBrowserNotificationPermission();
    setPermission(currentPerm);

    if (currentPerm === 'unsupported') {
      onNotify('Browser notifications are not supported here.');
      return;
    }

    if (currentPerm === 'default') {
      try {
        currentPerm = await Notification.requestPermission();
        setPermission(currentPerm);
      } catch {
        currentPerm = getBrowserNotificationPermission();
        setPermission(currentPerm);
      }
    }

    if (currentPerm === 'denied') {
      onNotify('Notifications are blocked in your browser settings.');
      return;
    }

    if (currentPerm !== 'granted') {
      onNotify('Allow browser notifications to send a test alert.');
      return;
    }

    try {
      const testNotif = new Notification('Kiseki · Release Alert Test', {
        body: 'Desktop notifications are working while this tab is open.',
        icon: sampleShow?.imageUrl || undefined,
      });
      testNotif.onclick = () => {
        window.focus();
        testNotif.close();
      };
      onNotify('Test notification sent');
    } catch {
      onNotify('Could not display a native notification in this environment.');
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const effectiveClientId = getEffectiveAniListClientId(draft.anilistClientId);
  const oauthUrl = effectiveClientId ? buildAniListOAuthUrl(effectiveClientId) : null;
  const redirectOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'https://your-app-origin';

  const previewUrl =
    draft.customUrlTemplate.trim() && sampleShow
      ? buildCustomWatchUrl(draft.customUrlTemplate, sampleShow)
      : null;

  const handleSave = () => {
    onSaveSettings({
      ...draft,
      customUrlTemplate: draft.customUrlTemplate.trim(),
      anilistClientId: draft.anilistClientId.trim(),
    });
    setSavedFlag(true);
    window.setTimeout(() => setSavedFlag(false), 1600);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="absolute inset-0 bg-[#050507]/82 backdrop-blur-md"
      />

      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 10, scale: 0.985 }}
        transition={{ duration: 0.28, ease: EASE }}
        className="kiseki-glass relative z-10 w-full max-w-[660px] max-h-[90vh] overflow-y-auto rounded-[20px] p-6 sm:p-7 flex flex-col gap-6"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] pb-4">
          <div>
            <p className="kiseki-mono text-[10px] uppercase tracking-[0.2em] text-[#9CA3AF] inline-flex items-center gap-1.5">
              <Settings className="h-3 w-3 text-[#A78BFA]" strokeWidth={1.6} />
              Preferences · 環境設定
            </p>
            <h2
              id="settings-modal-title"
              className="text-2xl font-semibold tracking-[-0.025em] text-[#F4F4F5] mt-1"
            >
              Launcher &amp;{' '}
              <span className="kiseki-serif italic font-normal text-[#A78BFA]">
                Sync Settings
              </span>
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings modal"
            className="h-8 w-8 rounded-full hover:bg-white/[0.08] flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>

        {/* Default Watch Action */}
        <div className="flex flex-col gap-2.5">
          <span className="kiseki-mono text-[10px] uppercase tracking-[0.18em] text-[#9CA3AF]">
            Default Watch Action
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {WATCH_ACTION_OPTIONS.map((opt) => {
              const active = draft.defaultWatchAction === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDraft((prev) => ({ ...prev, defaultWatchAction: opt.id }))}
                  className={`rounded-[10px] border p-3 text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-[#A78BFA]/50 bg-[#A78BFA]/[0.09] text-[#F4F4F5]'
                      : 'border-white/[0.08] bg-[#0B0B0F]/70 text-[#D4D4D8] hover:border-white/[0.16]'
                  }`}
                >
                  <p className="text-[13px] font-medium">{opt.label}</p>
                  <p className="text-[11px] text-[#9CA3AF] mt-0.5">{opt.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Custom URL Template */}
        <div className="flex flex-col gap-2">
          <label
            htmlFor="custom-url-template"
            className="kiseki-mono text-[10px] uppercase tracking-[0.18em] text-[#9CA3AF]"
          >
            Custom URL Template
          </label>
          <input
            id="custom-url-template"
            type="url"
            value={draft.customUrlTemplate}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, customUrlTemplate: e.target.value }))
            }
            placeholder="https://example.com/search?q={title}&ep={episode}"
            className="w-full rounded-[10px] bg-[#0B0B0F] border border-white/[0.12] px-3.5 py-2.5 text-[12.5px] text-[#F4F4F5] placeholder:text-[#71717A] focus:outline-none focus:border-[#A78BFA]/70"
          />
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#9CA3AF]">
            <span>
              Placeholders:{' '}
              <code className="kiseki-mono text-[#E4E4E7]">{'{title}'}</code>,{' '}
              <code className="kiseki-mono text-[#E4E4E7]">{'{episode}'}</code>,{' '}
              <code className="kiseki-mono text-[#E4E4E7]">{'{imdb_id}'}</code>
            </span>
            {previewUrl && (
              <a
                href={previewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[#A78BFA] hover:text-[#C4B5FD]"
              >
                Test URL
                <ExternalLink className="h-3 w-3" strokeWidth={1.6} />
              </a>
            )}
          </div>
        </div>

        {/* Streaming Region */}
        <div className="flex flex-col gap-2">
          <label
            htmlFor="streaming-region-select"
            className="kiseki-mono text-[10px] uppercase tracking-[0.18em] text-[#9CA3AF]"
          >
            Streaming Region (Watch Providers)
          </label>
          <select
            id="streaming-region-select"
            value={draft.streamingRegion}
            onChange={(e) =>
              setDraft((prev) => ({ ...prev, streamingRegion: e.target.value }))
            }
            className="w-full rounded-[10px] bg-[#0B0B0F] border border-white/[0.12] px-3.5 py-2.5 text-[13px] text-[#F4F4F5] focus:outline-none focus:border-[#A78BFA]/70"
          >
            {SUPPORTED_REGIONS.map((r) => (
              <option key={r.code} value={r.code} className="bg-[#0E0E12] text-[#F4F4F5]">
                {r.label}
              </option>
            ))}
          </select>
        </div>

        {/* Backup Reminder / Auto-Export + Data & Backup Access */}
        <div className="rounded-[12px] border border-white/[0.08] bg-[#0B0B0F]/80 p-4 flex flex-col gap-3.5">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-start gap-2.5 min-w-0">
              <Download className="h-4 w-4 text-[#A78BFA] shrink-0 mt-0.5" strokeWidth={1.6} />
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-[#F4F4F5]">
                  Backup Reminder / Auto-Export
                </p>
                <p className="text-[11.5px] text-[#9CA3AF] leading-relaxed mt-0.5">
                  Automatically downloads a timestamped JSON backup once per session after 5+ edits
                  (or every 30 minutes of changes). Off by default.
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={Boolean(draft.autoBackupEnabled)}
              aria-label="Backup Reminder / Auto-Export"
              onClick={() =>
                persistToggle({
                  autoBackupEnabled: !draft.autoBackupEnabled,
                })
              }
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#A78BFA]/70 ${
                draft.autoBackupEnabled
                  ? 'bg-[#A78BFA]/85 border-[#A78BFA]'
                  : 'bg-white/[0.07] border-white/[0.14]'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 rounded-full bg-[#F4F4F5] transition-transform duration-200 ease-out ${
                  draft.autoBackupEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {onOpenDataBackup && (
            <div className="pt-2 border-t border-white/[0.06]">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenDataBackup();
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.12] hover:border-[#A78BFA]/45 bg-white/[0.04] hover:bg-white/[0.08] px-3.5 py-1.5 text-[11.5px] font-medium text-[#E4E4E7] transition-colors cursor-pointer"
              >
                <Database className="h-3.5 w-3.5 text-[#A78BFA]" strokeWidth={1.6} />
                Open Data &amp; Backup (JSON / AniList / MDL)
              </button>
            </div>
          )}
        </div>

        {/* Release Alerts */}
        <div className="rounded-[12px] border border-white/[0.08] bg-[#0B0B0F]/80 p-4 flex flex-col gap-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Bell className="h-3.5 w-3.5 text-[#A78BFA]" strokeWidth={1.6} />
              <span className="kiseki-mono text-[10px] uppercase tracking-[0.18em] text-[#E4E4E7]">
                Release Alerts
              </span>
            </div>
            <span
              data-testid="notification-permission-status"
              className={`inline-flex items-center gap-1.5 kiseki-mono text-[9.5px] uppercase tracking-[0.1em] ${permissionBadge.textClass}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${permissionBadge.dotClass}`} />
              {permissionBadge.label}
            </span>
          </div>

          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[13px] font-medium text-[#F4F4F5]">
                Desktop notifications (while tab is open)
              </p>
              <p className="text-[11.5px] text-[#9CA3AF] leading-relaxed mt-0.5">
                Works while Kiseki is open in a browser tab. For closed-browser alerts, use
                Export Calendar (.ics) below.
              </p>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={Boolean(draft.desktopNotificationsEnabled)}
              aria-label="Desktop notifications (while tab is open)"
              onClick={() => void handleToggleDesktopNotifications()}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#A78BFA]/70 ${
                draft.desktopNotificationsEnabled
                  ? 'bg-[#A78BFA]/85 border-[#A78BFA]'
                  : 'bg-white/[0.07] border-white/[0.14]'
              }`}
            >
              <span
                className={`inline-block h-4 w-4 rounded-full bg-[#F4F4F5] transition-transform duration-200 ease-out ${
                  draft.desktopNotificationsEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => void handleSendTestNotification()}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.12] hover:border-[#A78BFA]/45 bg-white/[0.04] hover:bg-white/[0.08] px-3.5 py-1.5 text-[11.5px] font-medium text-[#E4E4E7] transition-colors cursor-pointer"
            >
              <Bell className="h-3.5 w-3.5 text-[#A78BFA]" strokeWidth={1.6} />
              Send Test Notification
            </button>

            <button
              type="button"
              onClick={onExportIcs}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.12] hover:border-[#A78BFA]/45 bg-white/[0.04] hover:bg-white/[0.08] px-3.5 py-1.5 text-[11.5px] font-medium text-[#E4E4E7] transition-colors cursor-pointer"
            >
              <CalendarPlus className="h-3.5 w-3.5 text-[#A78BFA]" strokeWidth={1.6} />
              Export .ics Calendar
            </button>
          </div>
        </div>

        {/* Optional Two-Way AniList OAuth */}
        <div className="rounded-[12px] border border-white/[0.08] bg-[#0B0B0F]/80 p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Link2 className="h-3.5 w-3.5 text-[#A78BFA]" strokeWidth={1.6} />
              <span className="kiseki-mono text-[10px] uppercase tracking-[0.18em] text-[#E4E4E7]">
                Two-Way AniList Sync (Optional OAuth)
              </span>
            </div>
            {aniListAuth && (
              <span className="inline-flex items-center gap-1.5 kiseki-mono text-[9.5px] uppercase tracking-[0.12em] text-[#A78BFA]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#A78BFA]" />
                Connected
              </span>
            )}
          </div>

          {aniListAuth ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                {aniListAuth.user?.avatar && (
                  <img
                    src={aniListAuth.user.avatar}
                    alt=""
                    className="h-8 w-8 rounded-full border border-white/[0.14] object-cover"
                  />
                )}
                <div>
                  <p className="text-[13px] font-medium text-[#F4F4F5]">
                    {aniListAuth.user?.name || 'AniList Account'}
                  </p>
                  <p className="kiseki-mono text-[10px] text-[#9CA3AF]">
                    Auto-syncs progress, status &amp; scores
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onDisconnectAniList}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.14] hover:border-rose-400/45 hover:text-rose-300 px-3.5 py-1.5 text-[11.5px] font-medium text-[#D4D4D8] transition-colors cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" strokeWidth={1.6} />
                Disconnect
              </button>
            </div>
          ) : (
            <>
              <p className="text-[12px] text-[#9CA3AF] leading-relaxed">
                Create an OAuth client in your AniList Developer Settings using redirect URL{' '}
                <code className="kiseki-mono inline-block whitespace-nowrap rounded-[4px] bg-white/[0.06] border border-white/[0.08] px-1.5 py-0.5 text-[10.5px] text-[#E4E4E7]">
                  {redirectOrigin}
                </code>
                , then paste the numeric Client ID below.
              </p>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  aria-label="AniList OAuth Client ID"
                  value={draft.anilistClientId}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, anilistClientId: e.target.value }))
                  }
                  placeholder="Numeric Client ID (or VITE_ANILIST_CLIENT_ID)"
                  className="flex-1 rounded-full bg-[#08080A] border border-white/[0.12] px-4 py-2 text-[12.5px] text-[#F4F4F5] placeholder:text-[#71717A] focus:outline-none focus:border-[#A78BFA]/70"
                />
                {oauthUrl ? (
                  <button
                    type="button"
                    onClick={() => {
                      onSaveSettings({
                        ...draft,
                        customUrlTemplate: draft.customUrlTemplate.trim(),
                        anilistClientId: draft.anilistClientId.trim(),
                      });
                      const stateNonce = generateOAuthState();
                      saveOAuthState(stateNonce);
                      const secureUrl = buildAniListOAuthUrl(effectiveClientId, stateNonce);
                      if (secureUrl) {
                        window.location.href = secureUrl;
                      }
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#F4F4F5] hover:bg-white text-[#08080A] px-4 py-2 text-[12px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                  >
                    Connect AniList
                    <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.8} />
                  </button>
                ) : (
                  <span className="inline-flex items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.03] px-4 py-2 text-[11.5px] text-[#71717A] whitespace-nowrap shrink-0">
                    Enter Client ID
                  </span>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/[0.08]">
          <div className="text-[11.5px] text-[#A78BFA] inline-flex items-center gap-1.5">
            {savedFlag && (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.8} />
                Saved locally
              </>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full px-4 py-1.5 text-[12px] font-medium text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="rounded-full bg-[#F4F4F5] hover:bg-white text-[#08080A] px-5 py-1.5 text-[12px] font-semibold transition-colors cursor-pointer"
            >
              Save Settings
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
