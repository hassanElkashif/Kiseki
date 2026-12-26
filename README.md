# Kiseki

A client-side Anime and Drama mood-board tracker and unified airing radar. Import your AniList public library or MyDramaList CSV/pasted list with zero login, track airing countdowns across both mediums in one tab, get episode release alerts, compare taste with friends, and launch straight into your next unwatched episode on Stremio, Stremio Web, or your own custom player.

**Live Demo:** https://kiseki-sandy.vercel.app/

## Features

* **Editorial Mood Board & Custom Pins:** Asymmetric 12-column poster layout with quote manifesto plates, scroll-linked parallax cards, mood-stamp and genre quick-filter pills, hover quick-actions (`+1 EP`, mood cycling, dossier view), and manual pinning of custom entries or Visual Notes.
* **Quick Search (`⌘K` / `Ctrl+K`):** Global command-palette search across your local archive, live AniList anime catalog, and live TMDB TV/drama catalog with inline mood selection and one-click pinning.
* **Unified Live Airing Radar:** Automatically combines ongoing anime (AniList GraphQL) and dramas (TMDB REST API) into one schedule grouped by Recently Aired (Unwatched), Airing Today, Next 7 Days, and Later / Upcoming. Uses 6-hour per-entry `localStorage` caching and excludes finished/backlog titles from Recently Aired.
* **Release Alerts & Calendar Export:**
  * **In-Site Notification Bell:** Header dropdown showing missed or newly aired episodes with quick `+1 EP`, `Watch Now`, dismiss, and mark-all-read actions.
  * **Desktop Notifications:** Optional browser notifications while Kiseki is open in a tab, complete with permission status, auto-persisted toggle, and a test notification button in Settings.
  * **Export to Calendar (`.ics`):** Downloads an RFC 5545 calendar file of upcoming tracked episodes with 10-minute reminder alarms so Google Calendar, Apple Calendar, or Windows Calendar can notify you even when the browser is closed.
* **One-Click Watch Now Launcher:**
  * **Stremio Deep-Link:** Opens the exact next unwatched episode (`stremio:///detail/series/{imdb_id}/{imdb_id}:{season}:{episode}`), falling back to the series page or search when needed.
  * **Stremio Web:** Same episode-level routing directly in the browser (`web.stremio.com`).
  * **Custom URL Template:** Configure any search URL with `{title}`, `{episode}`, and `{imdb_id}` placeholders in Settings.
  * **Official Watch Providers:** Shows regional streaming availability powered by TMDB.
* **Built-In Player (Trailers & BYO Video):** Plays official YouTube trailers inline via `youtube-nocookie.com`, or lets you load a local video file (`.mp4`, `.mkv`, `.webm`) or direct `.mp4` / `.m3u8` stream link (via `hls.js`) with `.srt` / `.vtt` subtitle support, speed/PiP/fullscreen controls, and an in-player `+1 EP` button.
* **Soul View, Soul Card PNG, & Taste Clash:**
  * **Soul View:** Personal bento profile displaying Mood DNA breakdown, `#1 All-Time` hero frame, pinned quote plate, and watch stats/streak.
  * **Soul Card Generator:** Renders a shareable 1080×1350 PNG card from your local library, any public AniList username, or 3 quick-pick presets, complete with a client-side taste roast and copyable share text.
  * **Taste Clash:** Compares two public AniList usernames to compute a compatibility score, shared favorites, biggest rating disagreements, dominant moods, and a downloadable 1080×1350 PNG card.
* **Gacha Backlog Randomizer & Tonight's Pick:**
  * **Gacha:** 3D flip-card randomizer drawing from your unwatched local backlog, optionally filtered by mood.
  * **Tonight's Pick:** 3-step live discovery wizard (medium → mood → episode commitment) powered by AniList GraphQL and TMDB `/discover/tv`.
* **Zero-Backend Persistence, Backup & Sync:**
  * All data lives in browser `localStorage` with cross-tab sync, a live header sync/activity indicator (`Saved` / `Synced`), a one-click JSON export icon in the header, and an optional smart auto-backup toggle in Settings.
  * **Data & Backup Modal** (accessible from `Watching` and `Settings`): JSON backup export/restore with merge-vs-replace preview, zero-login AniList public username import (preserving existing dramas and notes), and **MyDramaList (MDL)** header-detecting CSV and Smart Paste import with throttled TMDB auto-matching.
  * Optional two-way AniList sync using client-side OAuth (Implicit Grant with `sessionStorage` CSRF `state` validation and token expiry tracking) so `+1 EP`, status, and score updates sync back to your account.

## Quick Start

1. Clone the repo and install dependencies:

```bash
git clone https://github.com/hassanElkashif/Kiseki.git
cd Kiseki
npm install
```

2. Copy `.env.example` to `.env` and add your free TMDB API key:

```env
VITE_TMDB_API_KEY="your_tmdb_api_key_here"
VITE_ANILIST_CLIENT_ID=""
```

Get a free TMDB API key at [TMDB API Settings](https://www.themoviedb.org/settings/api). `VITE_ANILIST_CLIENT_ID` is optional and only needed for built-in two-way AniList OAuth sync.

3. Run locally:

```bash
npm run dev
```

## Scripts

```bash
npm run dev      # Start Vite dev server on port 3000
npm run lint     # Type-check with tsc --noEmit
npm run build    # Build production bundle into dist/
npm run preview  # Preview production build
```

## Deploy Your Own Copy

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/hassanElkashif/Kiseki&env=VITE_TMDB_API_KEY)

After deploying, you can optionally add `VITE_ANILIST_CLIENT_ID` in your Vercel project settings (set the AniList OAuth redirect URL to your deployed domain).

## Tech Stack

* React 19, TypeScript, Vite, Tailwind CSS, Framer Motion
* AniList GraphQL API and TMDB REST API
* `hls.js` for HLS stream playback, HTML5 Canvas for 1080×1350 PNG card exports
* Browser `localStorage`, `sessionStorage` (OAuth CSRF state), Notification API, and client-side `.ics` export (no backend, no database, no accounts required)

## Disclaimer

Kiseki does not host, stream, or distribute any copyrighted media files. It is a client-side tracking and metadata dashboard that links to official streaming providers, user-installed players (such as Stremio), user-configured URL templates, or local/direct media files provided directly by the user.

## License

MIT
