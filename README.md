# Kiseki

A client-side Anime and Drama mood-board tracker and unified airing radar. Import your AniList or MyDramaList library with zero login, track airing countdowns across both mediums in one tab, get episode release alerts, and launch straight into your next unwatched episode on Stremio, Stremio Web, or your own custom player.

**Live Demo:** https://kiseki-sandy.vercel.app/

## Features

* **Unified Live Airing Radar:** Automatically combines ongoing anime (AniList GraphQL) and dramas (TMDB REST API) into one schedule grouped by Airing Today, Next 7 Days, Later / Upcoming, and Recently Aired (Unwatched). Newly added or imported shows fetch airing data automatically in the background with 6-hour `localStorage` caching, and finished or backlog titles are filtered out of Recently Aired.
* **Release Alerts & Calendar Export:**
  * **In-Site Notification Bell:** Header dropdown showing missed or newly aired episodes with quick `+1 EP`, `Watch Now`, dismiss, and mark-all-read actions.
  * **Desktop Notifications:** Optional browser notifications while Kiseki is open in a tab, complete with permission status and a test notification button in Settings.
  * **Export to Calendar (`.ics`):** Downloads an RFC 5545 calendar file of upcoming tracked episodes with 10-minute reminder alarms so Google Calendar, Apple Calendar, or Windows Calendar can notify you even when the browser is closed.
* **One-Click Watch Now Launcher:**
  * **Stremio Deep-Link:** Opens the exact next unwatched episode (`stremio:///detail/series/{imdb_id}/{imdb_id}:{season}:{episode}`), falling back to the series page or search when needed.
  * **Stremio Web:** Same episode-level routing directly in the browser (`web.stremio.com`).
  * **Custom URL Template:** Configure any search URL with `{title}`, `{episode}`, and `{imdb_id}` placeholders in Settings.
  * **Official Watch Providers:** Shows regional streaming availability powered by TMDB.
* **Built-In Player (Trailers & BYO Video):** Plays official YouTube trailers inline via `youtube-nocookie.com`, or lets you load a local video file (`.mp4`, `.mkv`, `.webm`) or direct `.mp4` / `.m3u8` stream link with `.srt` / `.vtt` subtitle support and an in-player `+1 EP` button.
* **Zero-Backend Persistence & Sync:**
  * All data lives in your browser's `localStorage` with a one-click JSON export icon in the header, restore support, and an optional smart auto-backup toggle in Settings.
  * One-way CSV import (MyDramaList / MyAnimeList) and AniList username import with no login required.
  * Optional two-way AniList sync using client-side OAuth (Implicit Grant) so `+1 EP`, status, and score updates sync back to your account.
* **Editorial Mood Board & Gacha:** Asymmetric poster layout, quote plates, mood and genre quick-filter pills, refined hover transitions, quick episode tracking, and a Gacha backlog randomizer.

## Quick Start

1. Clone the repo and install dependencies:

```bash
git clone [https://github.com/hassanElkashif/Kiseki.git](https://github.com/hassanElkashif/Kiseki.git)
cd Kiseki
npm install
```

2. Copy `.env.example` to `.env` and add your free TMDB API key:

```env
VITE_TMDB_API_KEY=your_tmdb_api_key_here
VITE_ANILIST_CLIENT_ID=
```

Get a free TMDB API key at [TMDB API Settings](https://www.themoviedb.org/settings/api). `VITE_ANILIST_CLIENT_ID` is optional and only needed for built-in two-way AniList OAuth sync.

3. Run locally:

```bash
npm run dev
```

## Deploy Your Own Copy

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/hassanElkashif/Kiseki&env=VITE_TMDB_API_KEY)

After deploying, you can optionally add `VITE_ANILIST_CLIENT_ID` in your Vercel project settings (set the AniList OAuth redirect URL to your deployed domain).

## Tech Stack

* React, TypeScript, Vite, Tailwind CSS
* AniList GraphQL API and TMDB REST API
* Browser `localStorage`, Notification API, and client-side `.ics` export (no backend, no database, no accounts required)

## Disclaimer

Kiseki does not host, stream, or distribute any copyrighted media files. It is a client-side tracking and metadata dashboard that links to official streaming providers, user-installed players (such as Stremio), user-configured URL templates, or local/direct media files provided directly by the user.

## License

MIT
