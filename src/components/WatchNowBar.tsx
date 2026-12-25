import { useEffect, useState } from 'react';
import {
  ExternalLink,
  Film,
  Globe,
  MonitorPlay,
  Play,
  Tv2,
} from 'lucide-react';
import type { KisekiSettings, ShowEntry, ShowTrailer, ShowWatchProviders } from '../types';
import {
  buildCustomWatchUrl,
  buildStremioUrl,
  buildStremioWebUrl,
  getStremioTargetEpisode,
  isSafeYoutubeKey,
  isValidImdbId,
  sanitizeExternalUrl,
} from '../utils/settings';
import {
  fetchTmdbExternalIds,
  fetchTmdbTrailer,
  fetchTmdbWatchProviders,
  lookupTmdbMatchForShow,
} from '../utils/tmdb';

interface WatchNowBarProps {
  show: ShowEntry;
  settings: KisekiSettings;
  onUpdateShowMeta: (
    showId: string,
    patch: Partial<Pick<ShowEntry, 'imdbId' | 'tmdbId' | 'trailer' | 'watchProviders'>>
  ) => void;
  onOpenPlayer: (mode: 'trailer' | 'local', trailer?: ShowTrailer | null) => void;
  onOpenSettings: () => void;
  onNotify: (msg: string) => void;
}

export function WatchNowBar({
  show,
  settings,
  onUpdateShowMeta,
  onOpenPlayer,
  onOpenSettings,
  onNotify,
}: WatchNowBarProps) {
  const [isResolving, setIsResolving] = useState(false);

  // Resolve IMDb ID, Official Watch Providers, and Trailer lazily when opened
  useEffect(() => {
    const controller = new AbortController();
    let mounted = true;

    const needsProviders =
      !show.watchProviders ||
      show.watchProviders.region !== settings.streamingRegion ||
      Date.now() - show.watchProviders.fetchedAt > 12 * 60 * 60 * 1000;
    const needsImdb = !show.imdbId;
    const needsTrailer = show.trailer === undefined;

    if (!needsProviders && !needsImdb && !needsTrailer) {
      return () => controller.abort();
    }

    const run = async () => {
      setIsResolving(true);
      let activeTmdbId = show.tmdbId;
      const mediaType = show.mediaType || 'tv';
      const patch: Partial<Pick<ShowEntry, 'imdbId' | 'tmdbId' | 'trailer' | 'watchProviders'>> = {};

      // If no TMDB ID yet (e.g. AniList anime), optionally lookup via TMDB by title/year
      if (!activeTmdbId && (needsImdb || needsProviders || needsTrailer)) {
        const match = await lookupTmdbMatchForShow(show, controller.signal);
        if (match?.tmdbId) {
          activeTmdbId = match.tmdbId;
          patch.tmdbId = match.tmdbId;
          if (match.imdbId) patch.imdbId = match.imdbId;
        }
      }

      if (activeTmdbId && !controller.signal.aborted) {
        const tasks: Promise<void>[] = [];

        if (needsImdb && !patch.imdbId) {
          tasks.push(
            fetchTmdbExternalIds(activeTmdbId, mediaType, controller.signal).then((ext) => {
              if (ext?.imdbId) patch.imdbId = ext.imdbId;
            })
          );
        }

        if (needsProviders) {
          tasks.push(
            fetchTmdbWatchProviders(
              activeTmdbId,
              settings.streamingRegion,
              mediaType,
              controller.signal
            ).then((wp) => {
              if (wp) patch.watchProviders = wp;
            })
          );
        }

        if (needsTrailer && !show.trailer?.key) {
          tasks.push(
            fetchTmdbTrailer(activeTmdbId, mediaType, controller.signal).then((tr) => {
              patch.trailer = tr;
            })
          );
        }

        await Promise.all(tasks);
      }

      if (mounted && !controller.signal.aborted) {
        if (Object.keys(patch).length > 0) {
          onUpdateShowMeta(show.id, patch);
        }
        setIsResolving(false);
      }
    };

    void run();

    return () => {
      mounted = false;
      controller.abort();
    };
  }, [show.id, show.tmdbId, show.imdbId, show.mediaType, show.trailer, show.watchProviders, settings.streamingRegion, onUpdateShowMeta]);

  const stremioUrl = buildStremioUrl(show);
  const stremioWebUrl = buildStremioWebUrl(show);
  const hasValidImdb = isValidImdbId(show.imdbId);
  const stremioTargetEp = hasValidImdb ? getStremioTargetEpisode(show) : null;
  const stremioBadge = !hasValidImdb
    ? 'Search'
    : stremioTargetEp
      ? `S${stremioTargetEp.season} · EP ${String(stremioTargetEp.episode).padStart(2, '0')}`
      : show.mediaType === 'movie'
        ? 'Movie'
        : 'Series';
  const customUrl = buildCustomWatchUrl(settings.customUrlTemplate, show);
  const officialWatchLink = sanitizeExternalUrl(show.watchProviders?.link);
  const hasYoutubeTrailer =
    show.trailer?.site?.toLowerCase() === 'youtube' && isSafeYoutubeKey(show.trailer.key);

  const providers: ShowWatchProviders['providers'] = show.watchProviders?.providers ?? [];

  const handlePrimaryCustomClick = () => {
    if (!customUrl) {
      onNotify('Set a Custom URL Template in Launcher Settings first.');
      onOpenSettings();
    }
  };

  return (
    <div className="rounded-2xl bg-[#101014] border border-white/[0.08] p-4 sm:p-5 flex flex-col gap-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Play className="h-3.5 w-3.5 text-[#A78BFA]" strokeWidth={1.8} />
          <span className="kiseki-mono text-[10px] uppercase tracking-[0.2em] text-[#9CA3AF]">
            Watch Now
          </span>
        </div>

        <div className="flex items-center gap-2">
          {show.imdbId && (
            <span className="kiseki-mono text-[9.5px] uppercase tracking-[0.12em] text-[#9CA3AF]">
              IMDb · {show.imdbId}
            </span>
          )}
          <button
            type="button"
            onClick={onOpenSettings}
            className="kiseki-mono text-[9.5px] uppercase tracking-[0.12em] text-[#A78BFA] hover:text-[#C4B5FD] cursor-pointer"
          >
            Configure
          </button>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {/* 1. Open in Stremio (Desktop App) */}
        <a
          href={stremioUrl}
          className="sm:col-span-2 inline-flex items-center justify-between gap-2 rounded-[8px] bg-[#F4F4F5] hover:bg-white text-[#08080A] px-3.5 py-2.5 text-[12px] font-semibold transition-colors"
        >
          <span className="inline-flex items-center gap-2 whitespace-nowrap">
            <Tv2 className="h-3.5 w-3.5 shrink-0" strokeWidth={1.8} />
            Open in Stremio
          </span>
          <span className="kiseki-mono text-[9.5px] uppercase tracking-[0.08em] opacity-70 shrink-0">
            {stremioBadge}
          </span>
        </a>

        {/* 1b. Open in Stremio Web (Browser) */}
        <a
          href={stremioWebUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="sm:col-span-2 inline-flex items-center justify-between gap-2 rounded-[8px] bg-white/[0.09] hover:bg-white/[0.15] border border-white/[0.14] text-[#F4F4F5] px-3.5 py-2.5 text-[12px] font-medium transition-colors"
        >
          <span className="inline-flex items-center gap-2 whitespace-nowrap">
            <Globe className="h-3.5 w-3.5 text-[#A78BFA] shrink-0" strokeWidth={1.7} />
            Open in Stremio Web
          </span>
          <span className="inline-flex items-center gap-1 kiseki-mono text-[9.5px] uppercase tracking-[0.08em] text-[#9CA3AF] shrink-0">
            {stremioBadge}
            <ExternalLink className="h-2.5 w-2.5" strokeWidth={1.6} />
          </span>
        </a>

        {/* 2. Open Custom Link */}
        {customUrl ? (
          <a
            href={customUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="sm:col-span-2 inline-flex items-center justify-between gap-2 rounded-[8px] bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.12] text-[#F4F4F5] px-3.5 py-2.5 text-[12px] font-medium transition-colors"
          >
            <span className="inline-flex items-center gap-2 whitespace-nowrap">
              <ExternalLink className="h-3.5 w-3.5 text-[#A78BFA] shrink-0" strokeWidth={1.6} />
              Custom Link
            </span>
            <span className="kiseki-mono text-[9.5px] uppercase tracking-[0.08em] text-[#9CA3AF] shrink-0">
              EP {String(Math.min(show.totalEpisodes, show.episodesWatched + 1)).padStart(2, '0')}
            </span>
          </a>
        ) : (
          <button
            type="button"
            onClick={handlePrimaryCustomClick}
            className="sm:col-span-2 inline-flex items-center justify-between gap-2 rounded-[8px] bg-white/[0.04] hover:bg-white/[0.09] border border-dashed border-white/[0.14] text-[#D4D4D8] px-3.5 py-2.5 text-[12px] font-medium transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2 whitespace-nowrap">
              <ExternalLink className="h-3.5 w-3.5 text-[#9CA3AF] shrink-0" strokeWidth={1.6} />
              Custom Link
            </span>
            <span className="kiseki-mono text-[9.5px] uppercase tracking-[0.08em] text-[#9CA3AF] shrink-0">
              Set URL
            </span>
          </button>
        )}

        {/* 3. Watch Trailer */}
        <button
          type="button"
          onClick={() => onOpenPlayer('trailer', show.trailer)}
          className="inline-flex items-center justify-center gap-2 rounded-[8px] bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-[#F4F4F5] px-3.5 py-2 text-[12px] font-medium transition-colors cursor-pointer"
        >
          <Film className="h-3.5 w-3.5 text-[#A78BFA]/90" strokeWidth={1.6} />
          {hasYoutubeTrailer ? 'Watch Trailer' : 'Trailer / PV'}
        </button>

        {/* 4. Local / Direct Stream */}
        <button
          type="button"
          onClick={() => onOpenPlayer('local')}
          className="inline-flex items-center justify-center gap-2 rounded-[8px] bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-[#F4F4F5] px-3.5 py-2 text-[12px] font-medium transition-colors cursor-pointer"
        >
          <MonitorPlay className="h-3.5 w-3.5 text-[#A78BFA]/90" strokeWidth={1.6} />
          Local / Stream
        </button>
      </div>

      {/* Official Watch Providers (Region-aware) */}
      <div className="pt-2 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <span className="kiseki-mono text-[9.5px] uppercase tracking-[0.14em] text-[#9CA3AF] mr-1">
            {show.watchProviders?.region || settings.streamingRegion}:
          </span>
          {providers.length > 0 ? (
            providers.map((p) =>
              officialWatchLink ? (
                <a
                  key={p.name}
                  href={officialWatchLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.1] px-2.5 py-0.5 text-[10.5px] text-[#E4E4E7] transition-colors"
                >
                  {p.logoPath && (
                    <img
                      src={`https://image.tmdb.org/t/p/w45${p.logoPath}`}
                      alt=""
                      className="h-3.5 w-3.5 rounded-[3px] object-cover"
                    />
                  )}
                  {p.name}
                </a>
              ) : (
                <span
                  key={p.name}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-0.5 text-[10.5px] text-[#E4E4E7]"
                >
                  {p.name}
                </span>
              )
            )
          ) : (
            <span className="text-[11px] text-[#71717A]">
              {isResolving
                ? 'Checking official providers…'
                : 'No regional streaming listings found'}
            </span>
          )}
        </div>

        {officialWatchLink && (
          <a
            href={officialWatchLink}
            target="_blank"
            rel="noopener noreferrer"
            className="kiseki-mono text-[9.5px] uppercase tracking-[0.12em] text-[#9CA3AF] hover:text-[#F4F4F5] inline-flex items-center gap-1 shrink-0"
          >
            TMDB
            <ExternalLink className="h-2.5 w-2.5" strokeWidth={1.6} />
          </a>
        )}
      </div>
    </div>
  );
}
