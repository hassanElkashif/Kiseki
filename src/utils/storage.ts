import { INITIAL_SHOWS, INITIAL_STATE } from '../data/seed';
import type { AppState } from '../types';

const STORAGE_KEY = 'kiseki_archive_v1';
const SEED_IMAGE_MAP = new Map<string, string>(
  INITIAL_SHOWS.filter((s) => Boolean(s.imageUrl)).map((s) => [s.id, s.imageUrl!])
);

export function loadArchiveState(): AppState {
  if (typeof window === 'undefined') return INITIAL_STATE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_STATE;
    const parsed = JSON.parse(raw) as Partial<AppState>;
    if (!parsed || !Array.isArray(parsed.shows) || parsed.shows.length === 0) {
      return INITIAL_STATE;
    }
    const hydratedShows = parsed.shows.map((show) => {
      if (!show.imageUrl && SEED_IMAGE_MAP.has(show.id)) {
        return { ...show, imageUrl: SEED_IMAGE_MAP.get(show.id) };
      }
      return show;
    });
    return {
      shows: hydratedShows,
      pinnedQuoteShowId: parsed.pinnedQuoteShowId || hydratedShows[0].id,
      favoriteHeroId: parsed.favoriteHeroId || hydratedShows[0].id,
      streakDays: typeof parsed.streakDays === 'number' ? parsed.streakDays : INITIAL_STATE.streakDays,
      lastLogDate: parsed.lastLogDate || INITIAL_STATE.lastLogDate,
    };
  } catch {
    return INITIAL_STATE;
  }
}

export function saveArchiveState(state: AppState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors silently
  }
}
