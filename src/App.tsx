import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { MOOD_MAP, MOOD_STAMPS } from './data/seed';
import type {
  AppState,
  CsvPreviewRow,
  MoodStampId,
  ShowEntry,
  ViewMode,
} from './types';
import { stepEpisode } from './utils/archive';
import {
  hydrateSeedAnimeFromAniList,
  fetchAniListAiringBatch,
  mapAniListToShowUpdate,
  mergeAniListCollectionIntoShows,
  type AniListCollectionEntry,
} from './utils/anilist';
import {
  clearOAuthHashFromUrl,
  consumeOAuthState,
  extractOAuthCallbackFromHash,
  fetchAniListViewer,
  isAniListAuthExpired,
  loadAniListAuth,
  saveAniListAuth,
  syncAniListMediaListEntry,
  validateOAuthState,
} from './utils/anilistAuth';
import {
  hydrateSeedDramasFromTMDB,
  fetchTmdbAiringInfo,
  mapTmdbToShowUpdate,
} from './utils/tmdb';
import {
  getShowsNeedingRadarRefresh,
  loadRadarCache,
  parseAniListFuzzyDateToMs,
  parseTmdbAirDateToMs,
  saveRadarCache,
  type RadarCacheMap,
} from './utils/radar';
import {
  buildCustomWatchUrl,
  buildStremioUrl,
  loadSettings,
  sanitizeExternalUrl,
  saveSettings,
} from './utils/settings';
import {
  SYNC_ACTIVITY_STORAGE_KEY,
  downloadBackupFile,
  loadSyncActivity,
  saveSyncActivity,
  shouldTriggerAutoBackup,
  type SyncActivity,
  type SyncActivityKind,
} from './utils/backup';
import {
  DISMISSED_ALERTS_STORAGE_KEY,
  NOTIFIED_ALERTS_STORAGE_KEY,
  computeUnreadAlerts,
  downloadIcsFile,
  findDueDesktopNotifications,
  generateAiringScheduleIcs,
  getBrowserNotificationPermission,
  loadStringSet,
  saveStringSet,
} from './utils/alerts';
import { mergeMdlEntriesIntoShows, type MdlResolvedEntry } from './utils/mdl';
import { loadArchiveState, saveArchiveState } from './utils/storage';
import type {
  AniListAuthState,
  KisekiSettings,
  PlayerLaunchRequest,
  RadarAiringRecord,
  ShowTrailer,
  WatchStatus,
} from './types';
import { BoardView } from './components/BoardView';
import { DataBackupModal, type BackupModalTab } from './components/DataBackupModal';
import { GachaModal } from './components/GachaModal';
import { PinModal } from './components/PinModal';
import { PlayerModal } from './components/PlayerModal';
import { RadarView } from './components/RadarView';
import { SearchModal } from './components/SearchModal';
import { SettingsModal } from './components/SettingsModal';
import { ShowDetailModal } from './components/ShowDetailModal';
import { SoulView } from './components/SoulView';
import { TonightsPickModal } from './components/TonightsPickModal';
import { TopDock } from './components/TopDock';
import { WatchingView } from './components/WatchingView';

export default function App() {
  const [state, setState] = useState<AppState>(() => loadArchiveState());
  const [settings, setSettings] = useState<KisekiSettings>(() => loadSettings());
  const [aniListAuth, setAniListAuth] = useState<AniListAuthState | null>(() => loadAniListAuth());

  const [activeView, setActiveView] = useState<ViewMode>('board');
  const [activeMood, setActiveMood] = useState<MoodStampId | 'all'>('all');
  const [hoveredMoodHex, setHoveredMoodHex] = useState<string | null>(null);

  const [selectedShowId, setSelectedShowId] = useState<string | null>(null);
  const [isPinOpen, setIsPinOpen] = useState(false);
  const [isBackupOpen, setIsBackupOpen] = useState(false);
  const [backupInitialTab, setBackupInitialTab] = useState<BackupModalTab>('backup');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isGachaOpen, setIsGachaOpen] = useState(false);
  const [isTonightsPickOpen, setIsTonightsPickOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [playerRequest, setPlayerRequest] = useState<PlayerLaunchRequest | null>(null);

  const [radarCache, setRadarCache] = useState(() => loadRadarCache());
  const [isRefreshingRadar, setIsRefreshingRadar] = useState(false);

  const [dismissedAlertKeys, setDismissedAlertKeys] = useState<Set<string>>(() =>
    loadStringSet(DISMISSED_ALERTS_STORAGE_KEY)
  );
  const [notifiedAlertKeys, setNotifiedAlertKeys] = useState<Set<string>>(() =>
    loadStringSet(NOTIFIED_ALERTS_STORAGE_KEY)
  );
  const [alertClockMs, setAlertClockMs] = useState<number>(() => Date.now());

  const [lastActivity, setLastActivity] = useState<SyncActivity | null>(() =>
    loadSyncActivity()
  );
  const hasMountedSaveRef = useRef(false);
  const suppressNextSaveActivityRef = useRef(false);
  const stateRef = useRef<AppState>(state);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const recordActivity = useCallback((kind: SyncActivityKind) => {
    const next: SyncActivity = { kind, atMs: Date.now() };
    setLastActivity(next);
    saveSyncActivity(next);
  }, []);

  const [recentPulseId, setRecentPulseId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    saveArchiveState(state);
    if (!hasMountedSaveRef.current) {
      hasMountedSaveRef.current = true;
      setLastActivity((prev) => {
        if (prev) return prev;
        const seeded: SyncActivity = { kind: 'saved', atMs: Date.now() };
        saveSyncActivity(seeded);
        return seeded;
      });
      return;
    }
    if (suppressNextSaveActivityRef.current) {
      suppressNextSaveActivityRef.current = false;
      return;
    }
    recordActivity('saved');
  }, [state, recordActivity]);

  // Reload archive state & settings when updated from another browser tab
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === SYNC_ACTIVITY_STORAGE_KEY) {
        setLastActivity(loadSyncActivity());
      } else if (e.key === 'kiseki_archive_v1') {
        const reloaded = loadArchiveState();
        stateRef.current = reloaded;
        suppressNextSaveActivityRef.current = true;
        setState(reloaded);
        setLastActivity(loadSyncActivity() || { kind: 'saved', atMs: Date.now() });
      } else if (e.key === 'kiseki_settings_v1') {
        setSettings(loadSettings());
        setLastActivity(loadSyncActivity() || { kind: 'saved', atMs: Date.now() });
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  const flashToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 2600);
  }, []);

  // Clear expired stored AniList OAuth token cleanly on startup
  useEffect(() => {
    if (!aniListAuth || !isAniListAuthExpired(aniListAuth)) return;
    saveAniListAuth(null);
    setAniListAuth(null);
    flashToast('AniList session expired — reconnect in Settings.');
  }, [aniListAuth, flashToast]);

  // Capture AniList Implicit Grant OAuth token from URL hash fragment on mount
  useEffect(() => {
    const callback = extractOAuthCallbackFromHash(window.location.hash);
    if (!callback) return;
    clearOAuthHashFromUrl();

    const expectedState = consumeOAuthState();
    if (!validateOAuthState(expectedState, callback.state)) {
      flashToast('AniList sign-in rejected — invalid OAuth state. Try connecting again.');
      return;
    }

    const provisional: AniListAuthState = {
      token: callback.token,
      user: null,
      connectedAt: new Date().toISOString().slice(0, 10),
      expiresAt: callback.expiresAt ?? undefined,
    };
    setAniListAuth(provisional);
    saveAniListAuth(provisional);

    void fetchAniListViewer(callback.token).then((viewer) => {
      if (!viewer) {
        saveAniListAuth(null);
        setAniListAuth(null);
        flashToast('AniList sign-in failed — check your Client ID & redirect URL.');
        return;
      }
      const verified: AniListAuthState = {
        token: callback.token,
        user: viewer,
        connectedAt: new Date().toISOString().slice(0, 10),
        expiresAt: callback.expiresAt ?? undefined,
      };
      setAniListAuth(verified);
      saveAniListAuth(verified);
      recordActivity('synced');
      flashToast(`Connected AniList · @${viewer.name}`);
    });
  }, [flashToast, recordActivity]);

  // Hydrate pre-populated Anime (AniList) & K/C-Drama (TMDB) entries on startup
  useEffect(() => {
    const controller = new AbortController();
    void hydrateSeedAnimeFromAniList(
      state.shows,
      (showId, media) => {
        suppressNextSaveActivityRef.current = true;
        setState((prev) => ({
          ...prev,
          shows: prev.shows.map((s) =>
            s.id === showId ? mapAniListToShowUpdate(s, media) : s
          ),
        }));
      },
      controller.signal
    );
    void hydrateSeedDramasFromTMDB(
      state.shows,
      (showId, details) => {
        suppressNextSaveActivityRef.current = true;
        setState((prev) => ({
          ...prev,
          shows: prev.shows.map((s) =>
            s.id === showId ? mapTmdbToShowUpdate(s, details) : s
          ),
        }));
      },
      controller.signal
    );
    return () => controller.abort();
    // Run once on initial mount so cache/live sync doesn't loop on state changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Global Cmd+K / Ctrl+K quick search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const radarCacheRef = useRef<RadarCacheMap | null>(radarCache);
  const inFlightRadarIdsRef = useRef<Set<string>>(new Set());
  const failedRadarCooldownRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    radarCacheRef.current = radarCache;
  }, [radarCache]);

  // Fetch airing data only for the specified shows and merge into local cache immediately
  const fetchAiringForShows = useCallback(async (targets: ShowEntry[]) => {
    const nowMs = Date.now();
    const cooldownMs = 5 * 60 * 1000;
    const eligible = targets.filter((show) => {
      if (show.status !== 'watching' && show.status !== 'planned') return false;
      const hasId =
        (show.kind === 'Anime' && show.anilistId) ||
        ((show.kind === 'K-Drama' || show.kind === 'C-Drama') && show.tmdbId);
      if (!hasId) return false;
      if (inFlightRadarIdsRef.current.has(show.id)) return false;
      const lastAttempt = failedRadarCooldownRef.current.get(show.id);
      if (lastAttempt && nowMs - lastAttempt < cooldownMs) return false;
      return true;
    });

    if (eligible.length === 0) return;

    for (const show of eligible) {
      inFlightRadarIdsRef.current.add(show.id);
    }
    setIsRefreshingRadar(true);

    try {
      const animeWithIds = eligible.filter((s) => s.kind === 'Anime' && s.anilistId);
      const dramaWithIds = eligible.filter(
        (s) => (s.kind === 'K-Drama' || s.kind === 'C-Drama') && s.tmdbId
      );

      const [aniResults, tmdbResults] = await Promise.all([
        animeWithIds.length > 0
          ? fetchAniListAiringBatch(animeWithIds.map((s) => s.anilistId!))
          : Promise.resolve(new Map()),
        Promise.all(
          dramaWithIds.map(async (show) => ({
            show,
            info: await fetchTmdbAiringInfo(show.tmdbId!),
          }))
        ),
      ]);

      const fetchedAt = Date.now();
      const baseEntries = radarCacheRef.current?.entries || loadRadarCache()?.entries || {};
      const nextEntries: Record<string, RadarAiringRecord> = { ...baseEntries };
      const trailerPatches: Record<string, ShowTrailer> = {};
      let updatedAny = false;

      for (const show of animeWithIds) {
        const info = aniResults.get(show.anilistId!);
        if (!info) {
          failedRadarCooldownRef.current.set(show.id, fetchedAt);
          continue;
        }
        failedRadarCooldownRef.current.delete(show.id);
        const nextEp = info.nextAiringEpisode;
        nextEntries[show.id] = {
          showId: show.id,
          source: 'anilist',
          status: info.status || undefined,
          nextEpisodeNumber: nextEp?.episode,
          nextAiringAtMs: nextEp ? nextEp.airingAt * 1000 : undefined,
          nextAirDateOnly: false,
          lastAiredEpisodeNumber: nextEp
            ? Math.max(0, nextEp.episode - 1)
            : info.status === 'FINISHED' && info.episodes
              ? info.episodes
              : undefined,
          lastAiredAtMs: parseAniListFuzzyDateToMs(info.endDate),
          fetchedAt,
        };
        updatedAny = true;
        if (info.trailer?.id && info.trailer?.site) {
          trailerPatches[show.id] = {
            site: info.trailer.site,
            key: info.trailer.id,
          };
        }
      }

      for (const { show, info } of tmdbResults) {
        if (!info) {
          failedRadarCooldownRef.current.set(show.id, fetchedAt);
          continue;
        }
        failedRadarCooldownRef.current.delete(show.id);
        nextEntries[show.id] = {
          showId: show.id,
          source: 'tmdb',
          status: info.status,
          nextEpisodeNumber: info.nextEpisode?.episode_number,
          nextEpisodeName: info.nextEpisode?.name,
          nextAiringAtMs: parseTmdbAirDateToMs(info.nextEpisode?.air_date),
          nextAirDateOnly: true,
          lastAiredEpisodeNumber: info.lastEpisode?.episode_number,
          lastAiredAtMs: parseTmdbAirDateToMs(info.lastEpisode?.air_date),
          fetchedAt,
        };
        updatedAny = true;
      }

      if (Object.keys(trailerPatches).length > 0) {
        suppressNextSaveActivityRef.current = true;
        setState((prev) => ({
          ...prev,
          shows: prev.shows.map((s) =>
            trailerPatches[s.id] && !s.trailer?.key
              ? { ...s, trailer: trailerPatches[s.id] }
              : s
          ),
        }));
      }

      if (updatedAny) {
        const nextCache: RadarCacheMap = { updatedAt: fetchedAt, entries: nextEntries };
        radarCacheRef.current = nextCache;
        setRadarCache(nextCache);
        saveRadarCache(nextCache);
      }
    } finally {
      for (const show of eligible) {
        inFlightRadarIdsRef.current.delete(show.id);
      }
      setIsRefreshingRadar(inFlightRadarIdsRef.current.size > 0);
    }
  }, []);

  // Automatically refresh only missing or 6h-expired entries when Radar tab opens
  useEffect(() => {
    if (activeView !== 'radar') return;
    const currentEntries = radarCacheRef.current?.entries || loadRadarCache()?.entries || {};
    const staleOrMissing = getShowsNeedingRadarRefresh(state.shows, currentEntries);
    if (staleOrMissing.length > 0) {
      void fetchAiringForShows(staleOrMissing);
    }
  }, [activeView, state.shows, fetchAiringForShows]);

  // Persist dismissed and notified alert keys in localStorage
  useEffect(() => {
    saveStringSet(DISMISSED_ALERTS_STORAGE_KEY, dismissedAlertKeys);
  }, [dismissedAlertKeys]);

  useEffect(() => {
    saveStringSet(NOTIFIED_ALERTS_STORAGE_KEY, notifiedAlertKeys);
  }, [notifiedAlertKeys]);

  // Lightweight 60s client-side tick for live release alert checks while tab is open
  useEffect(() => {
    const id = window.setInterval(() => {
      setAlertClockMs(Date.now());
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  const unreadAlerts = useMemo(
    () =>
      computeUnreadAlerts(
        state.shows,
        radarCache?.entries || {},
        dismissedAlertKeys,
        alertClockMs
      ),
    [state.shows, radarCache, dismissedAlertKeys, alertClockMs]
  );

  // Fire native browser desktop notifications when enabled and new episodes air
  useEffect(() => {
    if (!settings.desktopNotificationsEnabled) return;
    if (getBrowserNotificationPermission() !== 'granted') return;

    const due = findDueDesktopNotifications(
      state.shows,
      radarCache?.entries || {},
      notifiedAlertKeys,
      alertClockMs
    );
    if (due.length === 0) return;

    const newlyNotified: string[] = [];
    for (const item of due) {
      try {
        const epNum = String(item.episodeNumber).padStart(2, '0');
        const notif = new Notification(item.show.title, {
          body: `EP ${epNum} is now available`,
          icon: item.show.imageUrl || undefined,
          tag: item.key,
        });
        notif.onclick = () => {
          window.focus();
          setSelectedShowId(item.show.id);
          notif.close();
        };
        newlyNotified.push(item.key);
      } catch {
        // Ignore environments where constructing Notification throws
      }
    }

    if (newlyNotified.length > 0) {
      setNotifiedAlertKeys((prev) => {
        const next = new Set(prev);
        for (const key of newlyNotified) next.add(key);
        return next;
      });
    }
  }, [
    settings.desktopNotificationsEnabled,
    state.shows,
    radarCache,
    notifiedAlertKeys,
    alertClockMs,
  ]);

  const handleDismissAlert = useCallback((alertKey: string) => {
    setDismissedAlertKeys((prev) => {
      const next = new Set(prev);
      next.add(alertKey);
      return next;
    });
  }, []);

  const handleMarkAllAlertsRead = useCallback(() => {
    if (unreadAlerts.length === 0) return;
    setDismissedAlertKeys((prev) => {
      const next = new Set(prev);
      for (const alert of unreadAlerts) next.add(alert.key);
      return next;
    });
    flashToast('Marked all alerts read');
  }, [unreadAlerts, flashToast]);

  const handleExportIcs = useCallback(() => {
    const { ics, eventCount } = generateAiringScheduleIcs(
      state.shows,
      radarCache?.entries || {},
      Date.now()
    );
    if (eventCount === 0) {
      flashToast('No upcoming episodes to export yet');
      return;
    }
    downloadIcsFile(ics);
    flashToast('Calendar exported');
  }, [state.shows, radarCache, flashToast]);

  const syncShowToAniListIfLinked = useCallback(
    (show: ShowEntry) => {
      if (!aniListAuth?.token || show.kind !== 'Anime' || !show.anilistId) return;
      void syncAniListMediaListEntry({
        token: aniListAuth.token,
        mediaId: show.anilistId,
        status: show.status,
        progress: show.episodesWatched,
        score: show.rating,
      }).then((outcome) => {
        if (outcome.ok) {
          recordActivity('synced');
        }
        flashToast(outcome.message);
      });
    },
    [aniListAuth, flashToast, recordActivity]
  );

  const editsSinceBackupRef = useRef(0);
  const lastAutoBackupAtRef = useRef<number | null>(null);
  const [userEditTick, setUserEditTick] = useState(0);

  const markUserEdit = useCallback(() => {
    editsSinceBackupRef.current += 1;
    setUserEditTick((prev) => prev + 1);
  }, []);

  const handleQuickExportBackup = useCallback(() => {
    downloadBackupFile(state);
    editsSinceBackupRef.current = 0;
    lastAutoBackupAtRef.current = Date.now();
    recordActivity('exported');
    flashToast('Backup saved');
  }, [state, flashToast, recordActivity]);

  // Optional smart auto-backup: once after 5+ edits, or every 30 minutes of changes
  useEffect(() => {
    if (userEditTick === 0) return;
    if (
      shouldTriggerAutoBackup({
        enabled: Boolean(settings.autoBackupEnabled),
        editsSinceBackup: editsSinceBackupRef.current,
        lastAutoBackupAtMs: lastAutoBackupAtRef.current,
      })
    ) {
      downloadBackupFile(state);
      editsSinceBackupRef.current = 0;
      lastAutoBackupAtRef.current = Date.now();
      recordActivity('exported');
      flashToast('Auto-backup saved');
    }
  }, [userEditTick, state, settings.autoBackupEnabled, flashToast, recordActivity]);

  const handleStepEpisode = useCallback(
    (showId: string, delta: number) => {
      const prev = stateRef.current;
      let completedTitle: string | null = null;
      let syncedEntry: ShowEntry | null = null;
      const todayIso = new Date().toISOString().slice(0, 10);
      let incrementedStreak = prev.streakDays;
      let nextLogDate = prev.lastLogDate;

      const nextShows = prev.shows.map((show) => {
        if (show.id !== showId) return show;
        const res = stepEpisode(show, delta, todayIso);
        if (res.justCompleted) {
          completedTitle = show.title;
        }
        if (delta > 0 && res.show.episodesWatched > show.episodesWatched && prev.lastLogDate !== todayIso) {
          incrementedStreak += 1;
          nextLogDate = todayIso;
        }
        if (res.show.episodesWatched !== show.episodesWatched) {
          syncedEntry = res.show;
        }
        return res.show;
      });

      const nextState: AppState = {
        ...prev,
        shows: nextShows,
        streakDays: incrementedStreak,
        lastLogDate: nextLogDate,
      };
      stateRef.current = nextState;
      setState(nextState);

      if (completedTitle) {
        setRecentPulseId(showId);
        flashToast(`Completed · ${completedTitle}`);
        window.setTimeout(() => {
          setRecentPulseId((curr) => (curr === showId ? null : curr));
        }, 1250);
      }

      if (syncedEntry) {
        markUserEdit();
        syncShowToAniListIfLinked(syncedEntry);
      }
    },
    [flashToast, syncShowToAniListIfLinked, markUserEdit]
  );

  const handleUpdateStatus = useCallback(
    (showId: string, status: WatchStatus) => {
      const prev = stateRef.current;
      let syncedEntry: ShowEntry | null = null;
      let movedIntoActive: ShowEntry | null = null;
      const todayIso = new Date().toISOString().slice(0, 10);

      const nextShows = prev.shows.map((show) => {
        if (show.id !== showId) return show;
        const nextWatched =
          status === 'completed' ? show.totalEpisodes : show.episodesWatched;
        const next: ShowEntry = {
          ...show,
          status,
          episodesWatched: nextWatched,
          lastUpdated: todayIso,
        };
        syncedEntry = next;
        const wasActive = show.status === 'watching' || show.status === 'planned';
        const isNowActive = status === 'watching' || status === 'planned';
        if (isNowActive && !wasActive) {
          movedIntoActive = next;
        }
        return next;
      });

      const nextState: AppState = { ...prev, shows: nextShows };
      stateRef.current = nextState;
      setState(nextState);

      if (syncedEntry) {
        markUserEdit();
        syncShowToAniListIfLinked(syncedEntry);
      }
      if (movedIntoActive) {
        failedRadarCooldownRef.current.delete(showId);
        void fetchAiringForShows([movedIntoActive]);
      }
    },
    [syncShowToAniListIfLinked, fetchAiringForShows, markUserEdit]
  );

  const handleUpdateScore = useCallback(
    (showId: string, score: number) => {
      const prev = stateRef.current;
      let syncedEntry: ShowEntry | null = null;

      const nextShows = prev.shows.map((show) => {
        if (show.id !== showId) return show;
        const next: ShowEntry = { ...show, rating: score };
        syncedEntry = next;
        return next;
      });

      const nextState: AppState = { ...prev, shows: nextShows };
      stateRef.current = nextState;
      setState(nextState);

      if (syncedEntry) {
        markUserEdit();
        syncShowToAniListIfLinked(syncedEntry);
      }
    },
    [syncShowToAniListIfLinked, markUserEdit]
  );

  const handleUpdateShowMeta = useCallback(
    (
      showId: string,
      patch: Partial<Pick<ShowEntry, 'imdbId' | 'tmdbId' | 'trailer' | 'watchProviders'>>
    ) => {
      const prev = stateRef.current;
      let needsRadarFetch: ShowEntry | null = null;

      const nextShows = prev.shows.map((show) => {
        if (show.id !== showId) return show;
        const next = { ...show, ...patch };
        if (
          patch.tmdbId &&
          !show.tmdbId &&
          (next.kind === 'K-Drama' || next.kind === 'C-Drama') &&
          (next.status === 'watching' || next.status === 'planned')
        ) {
          needsRadarFetch = next;
        }
        return next;
      });

      const nextState: AppState = { ...prev, shows: nextShows };
      stateRef.current = nextState;
      setState(nextState);

      if (needsRadarFetch) {
        failedRadarCooldownRef.current.delete(showId);
        void fetchAiringForShows([needsRadarFetch]);
      }
    },
    [fetchAiringForShows]
  );

  const handleDisconnectAniList = useCallback(() => {
    setAniListAuth(null);
    saveAniListAuth(null);
    flashToast('Disconnected AniList sync');
  }, [flashToast]);

  const handleRadarWatchNow = useCallback(
    (show: ShowEntry) => {
      if (settings.defaultWatchAction === 'stremio') {
        const link = document.createElement('a');
        link.href = buildStremioUrl(show);
        link.click();
        return;
      }
      if (settings.defaultWatchAction === 'custom') {
        const url = buildCustomWatchUrl(settings.customUrlTemplate, show);
        if (url) {
          const link = document.createElement('a');
          link.href = url;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.click();
          return;
        }
        flashToast('Configure a Custom URL Template in Settings.');
      }
      if (settings.defaultWatchAction === 'official') {
        const url = sanitizeExternalUrl(show.watchProviders?.link);
        if (url) {
          const link = document.createElement('a');
          link.href = url;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.click();
          return;
        }
      }
      setSelectedShowId(show.id);
    },
    [settings, flashToast]
  );

  const handleCycleMood = useCallback(
    (showId: string) => {
      setState((prev) => ({
        ...prev,
        shows: prev.shows.map((show) => {
          if (show.id !== showId) return show;
          const currIdx = MOOD_STAMPS.findIndex((m) => m.id === show.mood);
          const nextMood = MOOD_STAMPS[(currIdx + 1) % MOOD_STAMPS.length].id;
          return { ...show, mood: nextMood };
        }),
      }));
      markUserEdit();
    },
    [markUserEdit]
  );

  const handleUpdateMood = useCallback(
    (showId: string, mood: MoodStampId) => {
      setState((prev) => ({
        ...prev,
        shows: prev.shows.map((show) => (show.id === showId ? { ...show, mood } : show)),
      }));
      markUserEdit();
    },
    [markUserEdit]
  );

  const handleUpdateReflection = useCallback(
    (showId: string, quote: string, reflection: string) => {
      setState((prev) => ({
        ...prev,
        shows: prev.shows.map((show) =>
          show.id === showId ? { ...show, quote, reflection } : show
        ),
      }));
      markUserEdit();
    },
    [markUserEdit]
  );

  const handleCreateShow = useCallback(
    (entry: ShowEntry) => {
      const prev = stateRef.current;
      const alreadyExists = Boolean(
        (entry.anilistId && prev.shows.some((s) => s.anilistId === entry.anilistId)) ||
        (entry.tmdbId && prev.shows.some((s) => s.tmdbId === entry.tmdbId))
      );

      if (alreadyExists) {
        flashToast(`Already in archive · ${entry.title}`);
        return;
      }

      const nextState: AppState = {
        ...prev,
        shows: [entry, ...prev.shows].map((s, idx) => ({ ...s, index: idx + 1 })),
      };
      stateRef.current = nextState;
      setState(nextState);

      markUserEdit();
      flashToast(`Pinned · ${entry.title}`);
      setActiveView('board');
      if (entry.status === 'watching' || entry.status === 'planned') {
        failedRadarCooldownRef.current.delete(entry.id);
        void fetchAiringForShows([entry]);
      }
    },
    [flashToast, fetchAiringForShows, markUserEdit]
  );

  const openDataBackup = useCallback((tab: BackupModalTab = 'backup') => {
    setBackupInitialTab(tab);
    setIsBackupOpen(true);
  }, []);

  const handleImportCsvRows = useCallback(
    (rows: CsvPreviewRow[]) => {
      if (rows.length === 0) return;
      const prev = stateRef.current;
      const todayIso = new Date().toISOString().slice(0, 10);
      const existingTitles = new Set(prev.shows.map((s) => s.title.toLowerCase()));
      const additions: ShowEntry[] = rows
        .filter((r) => !existingTitles.has(r.title.toLowerCase()))
        .map((row, idx) => ({
          id: `import-${row.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}-${idx}`,
          index: prev.shows.length + idx + 1,
          title: row.title,
          originalTitle: row.originalTitle,
          year: row.year,
          kind: row.kind,
          studio: 'Imported CSV',
          episodesWatched: row.episodesWatched,
          totalEpisodes: row.totalEpisodes,
          minutesPerEpisode: row.kind === 'K-Drama' || row.kind === 'C-Drama' ? 60 : 24,
          status: row.status,
          mood: row.mood,
          format: idx % 3 === 0 ? 'cluster' : 'poster',
          artKey: 'custom',
          quote: `Imported from watchlist — ${row.year}.`,
          reflection: 'Added via CSV import.',
          traits: [MOOD_MAP[row.mood].shortLabel, row.kind],
          streaming: ['Archive Import'],
          cast: [{ name: 'Archive', role: 'Lead', initials: row.title.slice(0, 2).toUpperCase() }],
          rating: row.rating,
          lastUpdated: todayIso,
          isPinnedByUser: true,
        }));

      if (additions.length === 0) {
        flashToast('All entries already exist in archive');
        return;
      }

      const nextState: AppState = {
        ...prev,
        shows: [...prev.shows, ...additions].map((s, idx) => ({ ...s, index: idx + 1 })),
      };
      stateRef.current = nextState;
      setState(nextState);

      markUserEdit();
      flashToast(
        `Imported ${additions.length} new ${additions.length === 1 ? 'entry' : 'entries'} into archive`
      );
    },
    [flashToast, markUserEdit]
  );

  const handleApplyBackupState = useCallback(
    (nextState: AppState, message: string) => {
      setState(nextState);
      saveArchiveState(nextState);
      setSelectedShowId(null);
      flashToast(message);
      const staleOrMissing = getShowsNeedingRadarRefresh(
        nextState.shows,
        radarCacheRef.current?.entries || {}
      );
      if (staleOrMissing.length > 0) {
        void fetchAiringForShows(staleOrMissing);
      }
    },
    [flashToast, fetchAiringForShows]
  );

  const handleImportAniListEntries = useCallback(
    (entries: AniListCollectionEntry[], userName: string) => {
      const todayIso = new Date().toISOString().slice(0, 10);
      const result = mergeAniListCollectionIntoShows(state.shows, entries, todayIso);
      const nextState: AppState = {
        ...state,
        shows: result.shows,
      };
      suppressNextSaveActivityRef.current = true;
      setState(nextState);
      saveArchiveState(nextState);
      recordActivity('synced');
      flashToast(
        `AniList (@${userName}) · +${result.added} new, ${result.updated} updated`
      );
      const staleOrMissing = getShowsNeedingRadarRefresh(
        result.shows,
        radarCacheRef.current?.entries || {}
      );
      if (staleOrMissing.length > 0) {
        void fetchAiringForShows(staleOrMissing);
      }
      markUserEdit();
      return {
        added: result.added,
        updated: result.updated,
        skipped: result.skipped,
        sampleTitles: result.sampleTitles,
      };
    },
    [flashToast, state, fetchAiringForShows, markUserEdit, recordActivity]
  );

  const handleImportMdlEntries = useCallback(
    (resolved: MdlResolvedEntry[]) => {
      const todayIso = new Date().toISOString().slice(0, 10);
      const result = mergeMdlEntriesIntoShows(state.shows, resolved, todayIso);
      const nextState: AppState = {
        ...state,
        shows: result.shows,
      };
      setState(nextState);
      saveArchiveState(nextState);
      flashToast(`MDL · +${result.added} new, ${result.updated} updated`);

      if (result.affectedActiveShows.length > 0) {
        for (const show of result.affectedActiveShows) {
          failedRadarCooldownRef.current.delete(show.id);
        }
        void fetchAiringForShows(result.affectedActiveShows);
      }

      markUserEdit();
      return {
        added: result.added,
        updated: result.updated,
        unmatched: result.unmatched,
        sampleTitles: result.sampleTitles,
      };
    },
    [flashToast, state, fetchAiringForShows, markUserEdit]
  );

  const handleDeleteShow = useCallback(
    (showId: string) => {
      setState((prev) => {
        const remaining = prev.shows
          .filter((s) => s.id !== showId)
          .map((s, idx) => ({ ...s, index: idx + 1 }));
        return {
          ...prev,
          shows: remaining,
          favoriteHeroId:
            prev.favoriteHeroId === showId
              ? remaining[0]?.id || ''
              : prev.favoriteHeroId,
          pinnedQuoteShowId:
            prev.pinnedQuoteShowId === showId
              ? remaining[0]?.id || ''
              : prev.pinnedQuoteShowId,
        };
      });
      if (radarCacheRef.current?.entries[showId]) {
        const nextEntries = { ...radarCacheRef.current.entries };
        delete nextEntries[showId];
        const nextCache: RadarCacheMap = {
          updatedAt: radarCacheRef.current.updatedAt,
          entries: nextEntries,
        };
        radarCacheRef.current = nextCache;
        setRadarCache(nextCache);
        saveRadarCache(nextCache);
      }
      failedRadarCooldownRef.current.delete(showId);
      setSelectedShowId(null);
      markUserEdit();
      flashToast('Removed from archive');
    },
    [flashToast, markUserEdit]
  );

  const selectedShow = useMemo(
    () => state.shows.find((s) => s.id === selectedShowId) || null,
    [state.shows, selectedShowId]
  );

  // Subtle ambient background tint reacting to selected/hovered show's AniList cover color or active mood
  const ambientGlowColor = useMemo(() => {
    if (selectedShow) return selectedShow.accentColor || MOOD_MAP[selectedShow.mood].accentHex;
    if (hoveredMoodHex) return hoveredMoodHex;
    if (activeMood !== 'all') return MOOD_MAP[activeMood].accentHex;
    return '#A78BFA';
  }, [selectedShow, hoveredMoodHex, activeMood]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-screen bg-[#08080A] text-[#F4F4F5] overflow-x-clip">
        {/* Subtle 2% analog film-grain overlay */}
        <div className="kiseki-grain" aria-hidden="true" />

        {/* Full-viewport ultra-soft ambient atmospheric wash shifting smoothly on hover / mood filter */}
        <div
          className="fixed inset-0 pointer-events-none overflow-hidden z-0"
          aria-hidden="true"
        >
          <div
            className="absolute -top-40 left-1/2 -translate-x-1/2 h-[78vh] w-[92vw] max-w-[1600px] rounded-full blur-[160px] transition-colors duration-1000 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              backgroundColor: ambientGlowColor,
              opacity: hoveredMoodHex || activeMood !== 'all' || selectedShow ? 0.16 : 0.085,
              transitionProperty: 'background-color, opacity',
            }}
          />
          <div
            className="absolute top-[38vh] -right-48 h-[64vh] w-[54vw] rounded-full blur-[170px] transition-colors duration-1000 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              backgroundColor: ambientGlowColor,
              opacity: hoveredMoodHex || activeMood !== 'all' || selectedShow ? 0.11 : 0.05,
              transitionProperty: 'background-color, opacity',
            }}
          />
          <div
            className="absolute -bottom-48 -left-32 h-[58vh] w-[50vw] rounded-full blur-[160px] transition-colors duration-1000 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              backgroundColor: ambientGlowColor,
              opacity: hoveredMoodHex || activeMood !== 'all' ? 0.09 : 0.04,
              transitionProperty: 'background-color, opacity',
            }}
          />
        </div>

        {/* Floating Frosted Top Pill Dock */}
        <TopDock
          activeView={activeView}
          onChangeView={setActiveView}
          onOpenGacha={() => setIsGachaOpen(true)}
          onOpenTonightsPick={() => setIsTonightsPickOpen(true)}
          onOpenPin={() => setIsPinOpen(true)}
          onOpenSearch={() => setIsSearchOpen(true)}
          onExportBackup={handleQuickExportBackup}
          onOpenSettings={() => setIsSettingsOpen(true)}
          aniListUserName={aniListAuth?.user?.name || null}
          lastActivity={lastActivity}
          nowMs={alertClockMs}
          alerts={unreadAlerts}
          onStepEpisode={handleStepEpisode}
          onWatchNow={handleRadarWatchNow}
          onSelectShow={setSelectedShowId}
          onDismissAlert={handleDismissAlert}
          onMarkAllAlertsRead={handleMarkAllAlertsRead}
        />

        {/* Main Workspace Views */}
        <main className="relative z-10 min-h-[calc(100vh-80px)]">
          <AnimatePresence mode="wait">
            {activeView === 'board' && (
              <motion.div
                key="view-board"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              >
                <BoardView
                  shows={state.shows}
                  activeMood={activeMood}
                  onChangeMood={setActiveMood}
                  onSelectShow={setSelectedShowId}
                  onStepEpisode={handleStepEpisode}
                  onCycleMood={handleCycleMood}
                  onOpenPin={() => setIsPinOpen(true)}
                  onHoverShowMood={setHoveredMoodHex}
                  recentPulseId={recentPulseId}
                />
              </motion.div>
            )}

            {activeView === 'watching' && (
              <motion.div
                key="view-watching"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              >
                <WatchingView
                  shows={state.shows}
                  onStepEpisode={handleStepEpisode}
                  onSelectShow={setSelectedShowId}
                  onOpenCsvImport={() => openDataBackup('mdl')}
                  onOpenDataBackup={() => openDataBackup('backup')}
                  recentPulseId={recentPulseId}
                />
              </motion.div>
            )}

            {activeView === 'radar' && (
              <motion.div
                key="view-radar"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              >
                <RadarView
                  shows={state.shows}
                  radarRecords={radarCache?.entries || {}}
                  lastUpdatedAt={radarCache?.updatedAt || null}
                  isRefreshing={isRefreshingRadar}
                  onStepEpisode={handleStepEpisode}
                  onSelectShow={setSelectedShowId}
                  onWatchNow={handleRadarWatchNow}
                  onExportIcs={handleExportIcs}
                  recentPulseId={recentPulseId}
                />
              </motion.div>
            )}

            {activeView === 'soul' && (
              <motion.div
                key="view-soul"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              >
                <SoulView
                  shows={state.shows}
                  favoriteHeroId={state.favoriteHeroId}
                  pinnedQuoteShowId={state.pinnedQuoteShowId}
                  streakDays={state.streakDays}
                  onSelectShow={setSelectedShowId}
                  onOpenBoard={() => setActiveView('board')}
                  onOpenGacha={() => setIsGachaOpen(true)}
                  onNotify={flashToast}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </main>

        {/* Quiet Editorial Footer */}
        <footer className="relative z-10 border-t border-white/[0.06] py-6 px-4 sm:px-8">
          <div className="mx-auto max-w-[1220px] flex flex-col sm:flex-row items-center justify-between gap-2 kiseki-mono text-[10px] uppercase tracking-[0.18em] text-[#9CA3AF]/75">
            <span>Kiseki · 軌跡 Personal Cinema Archive</span>
            <span>Stored locally in browser</span>
          </div>
        </footer>

        {/* Ephemeral Frosted Toast */}
        <AnimatePresence>
          {toastMessage && (
            <motion.div
              role="status"
              aria-live="polite"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 kiseki-glass rounded-full px-4 py-2 text-[12px] text-[#F4F4F5] flex items-center gap-2 whitespace-nowrap"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[#A78BFA]" aria-hidden="true" />
              <span>{toastMessage}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Modals & Drawers */}
        <AnimatePresence>
          {selectedShow && (
            <ShowDetailModal
              key={`detail-${selectedShow.id}`}
              show={selectedShow}
              settings={settings}
              isFavoriteHero={state.favoriteHeroId === selectedShow.id}
              isPinnedQuote={state.pinnedQuoteShowId === selectedShow.id}
              recentPulseId={recentPulseId}
              disableEscape={isSettingsOpen || Boolean(playerRequest)}
              onClose={() => setSelectedShowId(null)}
              onStepEpisode={handleStepEpisode}
              onUpdateStatus={handleUpdateStatus}
              onUpdateScore={handleUpdateScore}
              onUpdateMood={handleUpdateMood}
              onUpdateReflection={handleUpdateReflection}
              onUpdateShowMeta={handleUpdateShowMeta}
              onOpenPlayer={(mode, trailer) =>
                setPlayerRequest({
                  show: selectedShow,
                  mode,
                  trailerKey: trailer?.key,
                  trailerSite: trailer?.site,
                })
              }
              onOpenSettings={() => setIsSettingsOpen(true)}
              onNotify={flashToast}
              onSetFavoriteHero={(id) => {
                setState((prev) => ({ ...prev, favoriteHeroId: id }));
                flashToast('Updated #1 All-Time Hero');
              }}
              onPinQuote={(id) => {
                setState((prev) => ({ ...prev, pinnedQuoteShowId: id }));
                flashToast('Pinned quote to Soul bento');
              }}
              onDeleteShow={handleDeleteShow}
            />
          )}

          {isPinOpen && (
            <PinModal
              key="pin-modal"
              shows={state.shows}
              nextIndex={state.shows.length + 1}
              onClose={() => setIsPinOpen(false)}
              onCreateShow={handleCreateShow}
              onSelectShow={setSelectedShowId}
            />
          )}

          {isBackupOpen && (
            <DataBackupModal
              key={`data-backup-modal-${backupInitialTab}`}
              currentState={state}
              initialTab={backupInitialTab}
              aniListAuth={aniListAuth}
              onOpenSettings={() => setIsSettingsOpen(true)}
              onDisconnectAniList={handleDisconnectAniList}
              onClose={() => setIsBackupOpen(false)}
              onApplyBackupState={handleApplyBackupState}
              onImportAniListEntries={handleImportAniListEntries}
              onImportMdlEntries={handleImportMdlEntries}
              onFlashError={flashToast}
              onBackupExported={() => recordActivity('exported')}
            />
          )}

          {isSettingsOpen && (
            <SettingsModal
              key="settings-modal"
              settings={settings}
              sampleShow={selectedShow || state.shows[0]}
              aniListAuth={aniListAuth}
              onSaveSettings={(next) => {
                setSettings(next);
                flashToast('Settings saved');
              }}
              onDisconnectAniList={handleDisconnectAniList}
              onExportIcs={handleExportIcs}
              onOpenDataBackup={() => openDataBackup('backup')}
              onNotify={flashToast}
              onClose={() => setIsSettingsOpen(false)}
            />
          )}

          {playerRequest && (
            <PlayerModal
              key={`player-${playerRequest.show.id}`}
              show={
                state.shows.find((s) => s.id === playerRequest.show.id) ||
                playerRequest.show
              }
              initialMode={playerRequest.mode}
              trailer={
                playerRequest.trailerKey && playerRequest.trailerSite
                  ? {
                      site: playerRequest.trailerSite,
                      key: playerRequest.trailerKey,
                    }
                  : state.shows.find((s) => s.id === playerRequest.show.id)?.trailer
              }
              onClose={() => setPlayerRequest(null)}
              onStepEpisode={handleStepEpisode}
            />
          )}

          {isGachaOpen && (
            <GachaModal
              key="gacha-modal"
              shows={state.shows}
              onClose={() => setIsGachaOpen(false)}
              onSelectShow={setSelectedShowId}
              onStartWatching={(id) => {
                handleStepEpisode(id, 1);
                setActiveView('watching');
              }}
            />
          )}

          {isTonightsPickOpen && (
            <TonightsPickModal
              key="tonights-pick-modal"
              settings={settings}
              existingShows={state.shows}
              onClose={() => setIsTonightsPickOpen(false)}
              onPinShow={(show) => {
                handleCreateShow({ ...show, index: state.shows.length + 1 });
              }}
              onOpenTrailer={(show, trailer) => {
                setPlayerRequest({
                  show,
                  mode: 'trailer',
                  trailerKey: trailer?.key,
                  trailerSite: trailer?.site,
                });
              }}
              onNotify={flashToast}
            />
          )}

          {isSearchOpen && (
            <SearchModal
              key="search-modal"
              shows={state.shows}
              nextIndex={state.shows.length + 1}
              onClose={() => setIsSearchOpen(false)}
              onSelectShow={setSelectedShowId}
              onCreateShow={handleCreateShow}
            />
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
