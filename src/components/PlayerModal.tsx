import {
  useEffect,
  useRef,
  useState,
  type DragEvent,
  type FormEvent,
} from 'react';
import { motion } from 'framer-motion';
import Hls from 'hls.js';
import {
  Check,
  Film,
  Link2,
  Maximize,
  Minimize,
  MonitorPlay,
  Pause,
  PictureInPicture2,
  Play,
  Plus,
  Subtitles,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { ShowEntry, ShowTrailer } from '../types';
import { formatEpisodeReadout } from '../utils/archive';
import {
  convertSrtToVtt,
  formatPlayerTime,
  isHlsUrl,
  validateDirectVideoUrl,
} from '../utils/player';
import { buildYoutubeEmbedUrl } from '../utils/settings';

interface PlayerModalProps {
  show: ShowEntry;
  initialMode: 'trailer' | 'local';
  trailer?: ShowTrailer | null;
  onClose: () => void;
  onStepEpisode: (showId: string, delta: number) => void;
}

const EASE = [0.22, 1, 0.36, 1] as const;
const PLAYBACK_SPEEDS = [0.75, 1, 1.25, 1.5, 2];

export function PlayerModal({
  show,
  initialMode,
  trailer,
  onClose,
  onStepEpisode,
}: PlayerModalProps) {
  const [mode, setMode] = useState<'trailer' | 'local'>(initialMode);
  const [videoSrc, setVideoSrc] = useState<string | null>(null);
  const [videoLabel, setVideoLabel] = useState<string>('');
  const [directUrlInput, setDirectUrlInput] = useState('');
  const [urlError, setUrlError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Subtitle state
  const [subtitleUrl, setSubtitleUrl] = useState<string | null>(null);
  const [subtitleName, setSubtitleName] = useState<string>('');

  // Custom HTML5 video controls state
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.9);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [justMarked, setJustMarked] = useState(false);

  const playerShellRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const subInputRef = useRef<HTMLInputElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const localObjectUrlRef = useRef<string | null>(null);
  const subtitleObjectUrlRef = useRef<string | null>(null);

  const embedUrl =
    trailer?.site?.toLowerCase() === 'youtube' ? buildYoutubeEmbedUrl(trailer.key) : null;

  // Cleanup object URLs & HLS instance on unmount
  useEffect(() => {
    return () => {
      hlsRef.current?.destroy();
      if (localObjectUrlRef.current) URL.revokeObjectURL(localObjectUrlRef.current);
      if (subtitleObjectUrlRef.current) URL.revokeObjectURL(subtitleObjectUrlRef.current);
    };
  }, []);

  // Keyboard shortcuts: Esc closes modal, Space toggles play/pause for local video
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      } else if (
        e.key === ' ' &&
        mode === 'local' &&
        videoSrc &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement)
      ) {
        e.preventDefault();
        togglePlay();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Track fullscreen changes
  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  // Attach HLS.js or direct video source whenever videoSrc changes
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !videoSrc || mode !== 'local') return;

    hlsRef.current?.destroy();
    hlsRef.current = null;

    if (isHlsUrl(videoSrc) && Hls.isSupported()) {
      const hls = new Hls({ enableWorker: true });
      hlsRef.current = hls;
      hls.loadSource(videoSrc);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        void video.play().catch(() => undefined);
      });
    } else {
      video.src = videoSrc;
      void video.play().catch(() => undefined);
    }

    return () => {
      hlsRef.current?.destroy();
      hlsRef.current = null;
    };
  }, [videoSrc, mode]);

  const loadLocalFile = (file: File) => {
    setUrlError(null);
    if (localObjectUrlRef.current) {
      URL.revokeObjectURL(localObjectUrlRef.current);
    }
    const objUrl = URL.createObjectURL(file);
    localObjectUrlRef.current = objUrl;
    setVideoSrc(objUrl);
    setVideoLabel(file.name);
    setMode('local');
  };

  const loadSubtitleFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const raw = typeof reader.result === 'string' ? reader.result : '';
      const vttText = file.name.toLowerCase().endsWith('.vtt')
        ? raw
        : convertSrtToVtt(raw);

      if (subtitleObjectUrlRef.current) {
        URL.revokeObjectURL(subtitleObjectUrlRef.current);
      }
      const blob = new Blob([vttText], { type: 'text/vtt;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      subtitleObjectUrlRef.current = url;
      setSubtitleUrl(url);
      setSubtitleName(file.name);
    };
    reader.readAsText(file);
  };

  const handleLoadDirectUrl = (e: FormEvent) => {
    e.preventDefault();
    setUrlError(null);
    const valid = validateDirectVideoUrl(directUrlInput);
    if (!valid) {
      setUrlError('Enter a valid http(s) direct .mp4, .webm, or .m3u8 stream URL.');
      return;
    }
    if (localObjectUrlRef.current) {
      URL.revokeObjectURL(localObjectUrlRef.current);
      localObjectUrlRef.current = null;
    }
    setVideoSrc(valid);
    setVideoLabel(valid);
    setMode('local');
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    if (/\.(srt|vtt)$/i.test(file.name)) {
      loadSubtitleFile(file);
    } else {
      loadLocalFile(file);
    }
  };

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      void video.play().catch(() => undefined);
    } else {
      video.pause();
    }
  };

  const handleSeek = (value: number) => {
    const video = videoRef.current;
    if (!video || !Number.isFinite(value)) return;
    video.currentTime = value;
    setCurrentTime(value);
  };

  const handleVolumeChange = (val: number) => {
    const video = videoRef.current;
    setVolume(val);
    setIsMuted(val === 0);
    if (video) {
      video.volume = val;
      video.muted = val === 0;
    }
  };

  const toggleMute = () => {
    const video = videoRef.current;
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (video) video.muted = nextMuted;
  };

  const cycleSpeed = () => {
    const idx = PLAYBACK_SPEEDS.indexOf(playbackRate);
    const next = PLAYBACK_SPEEDS[(idx + 1) % PLAYBACK_SPEEDS.length];
    setPlaybackRate(next);
    if (videoRef.current) videoRef.current.playbackRate = next;
  };

  const toggleFullscreen = () => {
    const el = playerShellRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
    } else {
      void el.requestFullscreen?.().catch(() => undefined);
    }
  };

  const togglePiP = async () => {
    const video = videoRef.current;
    if (!video) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (document.pictureInPictureEnabled) {
        await video.requestPictureInPicture();
      }
    } catch {
      // Ignore unsupported PiP errors
    }
  };

  const handleMarkWatched = () => {
    onStepEpisode(show.id, 1);
    setJustMarked(true);
    window.setTimeout(() => setJustMarked(false), 1600);
  };

  const isComplete = show.status === 'completed';

  return (
    <div
      ref={playerShellRef}
      className="fixed inset-0 z-[70] flex flex-col bg-[#050507]/96 backdrop-blur-xl"
      role="dialog"
      aria-modal="true"
      aria-labelledby="kiseki-player-title"
    >
      {/* Compact Top Overlay Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-white/[0.08] bg-[#08080A]/90 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="min-w-0">
            <h2
              id="kiseki-player-title"
              className="text-[14px] sm:text-[16px] font-semibold tracking-[-0.015em] text-[#F4F4F5] truncate"
            >
              {show.title}
            </h2>
            <p className="kiseki-mono text-[10px] uppercase tracking-[0.16em] text-[#9CA3AF]">
              {formatEpisodeReadout(show.episodesWatched, show.totalEpisodes)}
              {videoLabel && mode === 'local' ? ` · ${videoLabel}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Mode Switcher */}
          <div className="inline-flex items-center rounded-full bg-white/[0.05] border border-white/[0.08] p-0.5">
            <button
              type="button"
              onClick={() => setMode('trailer')}
              className={`px-3 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                mode === 'trailer'
                  ? 'bg-white/[0.14] text-[#F4F4F5]'
                  : 'text-[#9CA3AF] hover:text-[#F4F4F5]'
              }`}
            >
              <Film className="h-3 w-3" strokeWidth={1.6} />
              Trailer
            </button>
            <button
              type="button"
              onClick={() => setMode('local')}
              className={`px-3 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                mode === 'local'
                  ? 'bg-white/[0.14] text-[#F4F4F5]'
                  : 'text-[#9CA3AF] hover:text-[#F4F4F5]'
              }`}
            >
              <MonitorPlay className="h-3 w-3" strokeWidth={1.6} />
              BYO Video
            </button>
          </div>

          <button
            type="button"
            disabled={isComplete}
            onClick={handleMarkWatched}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#F4F4F5] hover:bg-white disabled:opacity-45 text-[#08080A] px-3.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer"
          >
            {justMarked ? (
              <>
                <Check className="h-3.5 w-3.5" strokeWidth={2.2} />
                Marked!
              </>
            ) : isComplete ? (
              'Completed'
            ) : (
              <>
                <Plus className="h-3.5 w-3.5" strokeWidth={2.2} />
                1 EP &amp; Mark Watched
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Kiseki Player"
            className="h-8 w-8 rounded-full bg-white/[0.06] hover:bg-white/[0.14] flex items-center justify-center text-[#E4E4E7] transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>
      </div>

      {/* Main Player Viewport */}
      <motion.div
        initial={{ opacity: 0, scale: 0.99 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.25, ease: EASE }}
        className="flex-1 min-h-0 flex flex-col items-center justify-center p-4 sm:p-6 overflow-y-auto"
      >
        {mode === 'trailer' ? (
          embedUrl ? (
            <div className="w-full max-w-[1120px] aspect-video rounded-[12px] overflow-hidden border border-white/[0.1] bg-black">
              <iframe
                src={embedUrl}
                title={`${show.title} official trailer`}
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
                className="w-full h-full border-0"
              />
            </div>
          ) : (
            <div className="kiseki-bento rounded-[16px] p-8 sm:p-12 max-w-[540px] w-full text-center flex flex-col items-center gap-3">
              <Film className="h-8 w-8 text-[#A78BFA]/70" strokeWidth={1.5} />
              <p className="kiseki-serif italic text-2xl text-[#F4F4F5]">
                No official YouTube trailer found yet.
              </p>
              <p className="text-[13px] text-[#9CA3AF]">
                Switch to BYO Video to play a local file or direct stream right inside Kiseki.
              </p>
              <button
                type="button"
                onClick={() => setMode('local')}
                className="mt-2 rounded-full bg-[#F4F4F5] hover:bg-white text-[#08080A] px-5 py-2 text-[12px] font-semibold transition-colors cursor-pointer"
              >
                Open BYO Video
              </button>
            </div>
          )
        ) : videoSrc ? (
          <div className="w-full max-w-[1160px] flex flex-col gap-3">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`relative w-full aspect-video rounded-[12px] overflow-hidden bg-black border transition-colors ${
                isDragging ? 'border-[#A78BFA]' : 'border-white/[0.1]'
              }`}
            >
              <video
                ref={videoRef}
                onClick={togglePlay}
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                onLoadedMetadata={(e) => {
                  setDuration(e.currentTarget.duration || 0);
                  e.currentTarget.volume = volume;
                  e.currentTarget.playbackRate = playbackRate;
                }}
                crossOrigin="anonymous"
                playsInline
                className="w-full h-full object-contain cursor-pointer"
              >
                {subtitleUrl && (
                  <track
                    key={subtitleUrl}
                    kind="subtitles"
                    src={subtitleUrl}
                    label={subtitleName || 'Subtitles'}
                    default
                  />
                )}
              </video>

              {/* Dark Editorial Control Bar */}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/70 to-transparent px-4 pb-3.5 pt-10 flex flex-col gap-2.5">
                {/* Seek Bar */}
                <div className="flex items-center gap-3">
                  <span className="kiseki-mono text-[10px] text-[#E4E4E7] w-11 shrink-0">
                    {formatPlayerTime(currentTime)}
                  </span>
                  <input
                    type="range"
                    aria-label="Seek video timeline"
                    min={0}
                    max={duration || 0}
                    step={0.1}
                    value={Math.min(currentTime, duration || 0)}
                    onChange={(e) => handleSeek(Number(e.target.value))}
                    className="flex-1 h-1 accent-[#A78BFA] cursor-pointer"
                  />
                  <span className="kiseki-mono text-[10px] text-[#9CA3AF] w-11 text-right shrink-0">
                    {formatPlayerTime(duration)}
                  </span>
                </div>

                {/* Controls Row */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={togglePlay}
                      aria-label={isPlaying ? 'Pause' : 'Play'}
                      className="h-8 w-8 rounded-full bg-white/[0.12] hover:bg-white/[0.2] flex items-center justify-center text-[#F4F4F5] cursor-pointer"
                    >
                      {isPlaying ? (
                        <Pause className="h-3.5 w-3.5" strokeWidth={1.8} />
                      ) : (
                        <Play className="h-3.5 w-3.5 fill-current ml-0.5" strokeWidth={1.5} />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={toggleMute}
                      aria-label={isMuted ? 'Unmute' : 'Mute'}
                      className="h-8 w-8 rounded-full hover:bg-white/[0.1] flex items-center justify-center text-[#E4E4E7] cursor-pointer"
                    >
                      {isMuted || volume === 0 ? (
                        <VolumeX className="h-4 w-4" strokeWidth={1.6} />
                      ) : (
                        <Volume2 className="h-4 w-4" strokeWidth={1.6} />
                      )}
                    </button>

                    <input
                      type="range"
                      aria-label="Volume"
                      min={0}
                      max={1}
                      step={0.05}
                      value={isMuted ? 0 : volume}
                      onChange={(e) => handleVolumeChange(Number(e.target.value))}
                      className="w-20 h-1 accent-[#A78BFA] cursor-pointer hidden sm:block"
                    />
                  </div>

                  <div className="flex items-center gap-1.5">
                    <input
                      ref={subInputRef}
                      type="file"
                      accept=".srt,.vtt,text/vtt"
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) loadSubtitleFile(file);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => subInputRef.current?.click()}
                      className="inline-flex items-center gap-1 rounded-full bg-white/[0.08] hover:bg-white/[0.14] px-2.5 py-1 kiseki-mono text-[10px] uppercase tracking-[0.08em] text-[#E4E4E7] cursor-pointer"
                    >
                      <Subtitles className="h-3 w-3 text-[#A78BFA]" strokeWidth={1.6} />
                      {subtitleName ? 'Sub On' : '.SRT/.VTT'}
                    </button>

                    <button
                      type="button"
                      onClick={cycleSpeed}
                      aria-label="Cycle playback speed"
                      className="rounded-full bg-white/[0.08] hover:bg-white/[0.14] px-2.5 py-1 kiseki-mono text-[10px] text-[#E4E4E7] cursor-pointer"
                    >
                      {playbackRate}x
                    </button>

                    <button
                      type="button"
                      onClick={() => void togglePiP()}
                      aria-label="Picture in picture"
                      className="h-8 w-8 rounded-full hover:bg-white/[0.12] flex items-center justify-center text-[#E4E4E7] cursor-pointer"
                    >
                      <PictureInPicture2 className="h-3.5 w-3.5" strokeWidth={1.6} />
                    </button>

                    <button
                      type="button"
                      onClick={toggleFullscreen}
                      aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                      className="h-8 w-8 rounded-full hover:bg-white/[0.12] flex items-center justify-center text-[#E4E4E7] cursor-pointer"
                    >
                      {isFullscreen ? (
                        <Minimize className="h-3.5 w-3.5" strokeWidth={1.6} />
                      ) : (
                        <Maximize className="h-3.5 w-3.5" strokeWidth={1.6} />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#9CA3AF]">
              <button
                type="button"
                onClick={() => {
                  setVideoSrc(null);
                  setVideoLabel('');
                }}
                className="underline hover:text-[#F4F4F5] cursor-pointer"
              >
                Switch video source
              </button>
              <span>
                Kiseki does not host media files — plays only local files or user-provided direct
                streams.
              </span>
            </div>
          </div>
        ) : (
          <div className="w-full max-w-[660px] flex flex-col gap-4">
            {/* Drag & Drop Local Video */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`rounded-[16px] border border-dashed p-8 text-center flex flex-col items-center gap-3 transition-colors ${
                isDragging
                  ? 'border-[#A78BFA]/70 bg-[#A78BFA]/[0.08]'
                  : 'border-white/[0.14] bg-[#0B0B0F]/80'
              }`}
            >
              <Upload className="h-6 w-6 text-[#A78BFA]/90" strokeWidth={1.5} />
              <p className="text-[15px] font-medium text-[#F4F4F5]">
                Drop a local video file (.mp4, .mkv, .webm)
              </p>
              <p className="kiseki-mono text-[10px] uppercase tracking-[0.14em] text-[#9CA3AF]">
                Optional: drop .srt or .vtt subtitles too
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept="video/*,.mkv,.mp4,.webm"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) loadLocalFile(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-1 rounded-full bg-[#F4F4F5] hover:bg-white text-[#08080A] px-5 py-2 text-[12px] font-semibold transition-colors cursor-pointer"
              >
                Choose Video File
              </button>
            </div>

            {/* Direct Stream URL */}
            <form
              onSubmit={handleLoadDirectUrl}
              className="rounded-[14px] border border-white/[0.08] bg-[#101014] p-4 flex flex-col gap-2.5"
            >
              <label
                htmlFor="direct-stream-input"
                className="kiseki-mono text-[10px] uppercase tracking-[0.16em] text-[#9CA3AF]"
              >
                Or paste direct .mp4 / .m3u8 URL
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Link2
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#9CA3AF]"
                    strokeWidth={1.5}
                  />
                  <input
                    id="direct-stream-input"
                    type="url"
                    value={directUrlInput}
                    onChange={(e) => {
                      setDirectUrlInput(e.target.value);
                      if (urlError) setUrlError(null);
                    }}
                    placeholder="https://example.com/video.mp4 or .m3u8"
                    className="w-full rounded-full bg-[#08080A] border border-white/[0.12] pl-9 pr-4 py-2 text-[12.5px] text-[#F4F4F5] placeholder:text-[#71717A] focus:outline-none focus:border-[#A78BFA]/70"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-full bg-white/[0.1] hover:bg-white/[0.16] border border-white/[0.14] px-4 py-2 text-[12px] font-medium text-[#F4F4F5] transition-colors shrink-0 cursor-pointer"
                >
                  Load Stream
                </button>
              </div>
              {urlError && (
                <p role="alert" className="text-[11.5px] text-rose-300">
                  {urlError}
                </p>
              )}
            </form>

            <p className="text-center text-[11.5px] text-[#9CA3AF]">
              Kiseki does not host media files. Local files stay inside your browser memory, and
              direct stream URLs load straight from the source you provide.
            </p>
          </div>
        )}
      </motion.div>
    </div>
  );
}
