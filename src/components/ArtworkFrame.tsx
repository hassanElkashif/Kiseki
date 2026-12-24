import { useEffect, useState } from 'react';
import { MOOD_MAP } from '../data/seed';
import type { ShowEntry } from '../types';

interface ArtworkFrameProps {
  show: ShowEntry;
  className?: string;
  imageClassName?: string;
  compact?: boolean;
  preferBanner?: boolean;
}

function BespokePosterArtwork({ show, compact = false }: { show: ShowEntry; compact?: boolean }) {
  const mood = MOOD_MAP[show.mood];
  const artKey = show.artKey || 'custom';

  if (artKey === 'chainsaw') {
    return (
      <div className="relative h-full w-full overflow-hidden bg-[#0D0A0E]">
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 68% 28%, rgba(167,139,250,0.22) 0%, rgba(112,38,52,0.26) 36%, rgba(8,8,10,0.96) 78%)',
          }}
        />
        <svg
          className="absolute inset-0 h-full w-full opacity-55"
          viewBox="0 0 360 480"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="235" cy="145" r="96" stroke="rgba(244,244,245,0.14)" strokeWidth="1" />
          <circle cx="235" cy="145" r="68" fill="rgba(13,10,14,0.88)" stroke="rgba(167,139,250,0.28)" strokeWidth="1" />
          <line x1="25" y1="360" x2="340" y2="88" stroke="rgba(244,244,245,0.18)" strokeWidth="1" />
          <line x1="45" y1="385" x2="345" y2="128" stroke="rgba(180,75,92,0.34)" strokeWidth="1.5" />
          <path d="M0 320 L190 210 L360 290 L360 480 L0 480 Z" fill="rgba(8,8,10,0.58)" />
        </svg>
        {!compact && (
          <div className="absolute inset-x-0 top-1/3 flex items-center justify-center pointer-events-none select-none px-4">
            <span className="kiseki-serif italic text-4xl sm:text-5xl tracking-tight text-white/18 text-center leading-none">
              {show.originalTitle}
            </span>
          </div>
        )}
      </div>
    );
  }

  if (artKey === 'rational') {
    return (
      <div className="relative h-full w-full overflow-hidden bg-[#0A0E0E]">
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at 25% 18%, rgba(168,184,162,0.20) 0%, rgba(28,36,36,0.45) 45%, rgba(8,8,10,0.96) 85%)',
          }}
        />
        <svg
          className="absolute inset-0 h-full w-full opacity-55"
          viewBox="0 0 420 260"
          fill="none"
          aria-hidden="true"
        >
          {Array.from({ length: 7 }).map((_, i) => (
            <line
              key={`v-${i}`}
              x1={60 * i + 20}
              y1="0"
              x2={60 * i + 20}
              y2="260"
              stroke="rgba(255,255,255,0.06)"
              strokeWidth="1"
            />
          ))}
          {Array.from({ length: 4 }).map((_, i) => (
            <line
              key={`h-${i}`}
              x1="0"
              y1={56 * i + 36}
              x2="420"
              y2={56 * i + 36}
              stroke="rgba(255,255,255,0.05)"
              strokeWidth="1"
            />
          ))}
          <rect x="78" y="36" width="62" height="112" fill="rgba(168,184,162,0.09)" />
          <rect x="260" y="92" width="60" height="56" fill="rgba(220,198,164,0.12)" />
          <circle cx="315" cy="60" r="32" fill="rgba(220,198,164,0.10)" />
        </svg>
        {!compact && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none">
            <span className="kiseki-serif italic text-3xl sm:text-4xl text-white/22 tracking-wide">
              {show.originalTitle}
            </span>
          </div>
        )}
      </div>
    );
  }

  if (artKey === 'secret-affair') {
    return (
      <div className="relative h-full w-full overflow-hidden bg-[#0E0A0D]">
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 42%, rgba(196,155,184,0.22) 0%, rgba(44,28,38,0.42) 44%, rgba(8,8,10,0.98) 82%)',
          }}
        />
        <svg
          className="absolute inset-0 h-full w-full opacity-55"
          viewBox="0 0 360 480"
          fill="none"
          aria-hidden="true"
        >
          {/* Minimalist grand piano key shadows */}
          {Array.from({ length: 12 }).map((_, i) => (
            <rect
              key={`k-${i}`}
              x={i * 30}
              y={290}
              width="29"
              height="190"
              fill={i % 2 === 0 ? 'rgba(244,244,245,0.04)' : 'rgba(244,244,245,0.015)'}
              stroke="rgba(255,255,255,0.04)"
              strokeWidth="0.75"
            />
          ))}
          {[1, 2, 4, 5, 6, 8, 9, 11].map((idx) => (
            <rect
              key={`b-${idx}`}
              x={idx * 30 - 9}
              y={290}
              width="17"
              height="108"
              fill="rgba(8,8,10,0.92)"
              stroke="rgba(196,155,184,0.16)"
              strokeWidth="0.75"
            />
          ))}
          <line x1="180" y1="0" x2="180" y2="290" stroke="rgba(196,155,184,0.28)" strokeWidth="1" />
          <ellipse cx="180" cy="182" rx="84" ry="84" stroke="rgba(244,244,245,0.08)" strokeWidth="1" />
          <circle cx="180" cy="182" r="3" fill="rgba(244,244,245,0.55)" />
        </svg>
        {!compact && (
          <div className="absolute inset-x-0 top-1/4 flex items-center justify-center pointer-events-none select-none">
            <span className="kiseki-serif italic text-6xl text-white/20 tracking-[0.18em]">
              {show.originalTitle}
            </span>
          </div>
        )}
      </div>
    );
  }

  if (artKey === 'bonus-book') {
    return (
      <div className="relative h-full w-full overflow-hidden bg-[#100E0C]">
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at 74% 30%, rgba(201,168,124,0.22) 0%, rgba(56,52,44,0.34) 45%, rgba(8,8,10,0.96) 86%)',
          }}
        />
        <svg
          className="absolute inset-0 h-full w-full opacity-55"
          viewBox="0 0 420 260"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M210 212 C160 190 95 190 48 206 L48 56 C95 40 160 40 210 62 Z"
            fill="rgba(244,244,245,0.035)"
            stroke="rgba(255,255,255,0.09)"
            strokeWidth="1"
          />
          <path
            d="M210 212 C260 190 325 190 372 206 L372 56 C325 40 260 40 210 62 Z"
            fill="rgba(244,244,245,0.025)"
            stroke="rgba(255,255,255,0.09)"
            strokeWidth="1"
          />
          <line x1="210" y1="54" x2="210" y2="220" stroke="rgba(201,168,124,0.3)" strokeWidth="1" />
          <line x1="80" y1="100" x2="176" y2="100" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
          <line x1="80" y1="122" x2="162" y2="122" stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
          <line x1="244" y1="100" x2="340" y2="100" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
          <line x1="244" y1="122" x2="322" y2="122" stroke="rgba(255,255,255,0.06)" strokeWidth="1" />
        </svg>
        {!compact && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none px-6 text-center">
            <span className="kiseki-serif italic text-3xl sm:text-4xl text-white/22">
              {show.originalTitle}
            </span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#0D0D12]">
      <div
        className="absolute inset-0"
        style={{
          background: `radial-gradient(circle at 38% 28%, ${mood.accentHex}33 0%, rgba(16,16,20,0.92) 62%, #08080A 100%)`,
        }}
      />
      <svg
        className="absolute inset-0 h-full w-full opacity-40"
        viewBox="0 0 360 360"
        fill="none"
        aria-hidden="true"
      >
        <line x1="180" y1="0" x2="180" y2="360" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
        <circle cx="180" cy="180" r="88" stroke={`${mood.accentHex}44`} strokeWidth="1" />
        <circle cx="180" cy="180" r="46" stroke="rgba(255,255,255,0.09)" strokeWidth="1" />
      </svg>
      {!compact && (
        <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center select-none pointer-events-none">
          <span className="kiseki-serif italic text-4xl sm:text-5xl text-white/20 leading-tight">
            {show.originalTitle || show.title}
          </span>
        </div>
      )}
    </div>
  );
}

export function ArtworkFrame({
  show,
  className = '',
  imageClassName = '',
  compact = false,
  preferBanner = false,
}: ArtworkFrameProps) {
  const candidates = [
    preferBanner ? show.bannerUrl : undefined,
    show.imageUrl,
    show.fallbackImageUrl,
  ].filter((u, idx, arr): u is string => Boolean(u && u.trim().length > 0 && arr.indexOf(u) === idx));

  const [candidateIdx, setCandidateIdx] = useState(0);

  useEffect(() => {
    setCandidateIdx(0);
  }, [show.id, show.imageUrl, show.bannerUrl, preferBanner]);

  const activeUrl = candidates[candidateIdx];
  const isPositioned = /\b(absolute|fixed)\b/.test(className);

  return (
    <div className={`${isPositioned ? '' : 'relative '}overflow-hidden bg-[#0D0D11] ${className}`}>
      {activeUrl ? (
        <img
          src={activeUrl}
          alt={show.title}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setCandidateIdx((prev) => prev + 1)}
          className={`h-full w-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${imageClassName}`}
        />
      ) : (
        <div
          className={`h-full w-full transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${imageClassName}`}
        >
          <BespokePosterArtwork show={show} compact={compact} />
        </div>
      )}
    </div>
  );
}
