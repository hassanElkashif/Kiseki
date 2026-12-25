import type { AniListAuthState, AniListViewer, WatchStatus } from '../types';

export const ANILIST_AUTH_STORAGE_KEY = 'kiseki_anilist_auth_v1';
const ANILIST_ENDPOINT = 'https://graphql.anilist.co';
const ANILIST_AUTH_AUTHORIZE_URL = 'https://anilist.co/api/v2/oauth/authorize';

export function getEffectiveAniListClientId(settingsClientId?: string): string {
  const fromSettings = (settingsClientId || '').trim();
  if (fromSettings) return fromSettings;
  if (typeof import.meta !== 'undefined' && import.meta.env?.VITE_ANILIST_CLIENT_ID) {
    return String(import.meta.env.VITE_ANILIST_CLIENT_ID).trim();
  }
  return '';
}

export function buildAniListOAuthUrl(clientId: string): string | null {
  const clean = clientId.trim();
  if (!/^\d+$/.test(clean)) return null;
  return `${ANILIST_AUTH_AUTHORIZE_URL}?client_id=${encodeURIComponent(clean)}&response_type=token`;
}

export function extractAccessTokenFromHash(hash: string): string | null {
  if (!hash || !hash.includes('access_token=')) return null;
  const cleaned = hash.startsWith('#') ? hash.slice(1) : hash;
  const params = new URLSearchParams(cleaned);
  const token = params.get('access_token')?.trim();
  if (!token || token.length < 10) return null;
  return token;
}

export function clearOAuthHashFromUrl(): void {
  if (typeof window === 'undefined') return;
  try {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  } catch {
    // Ignore history API restrictions
  }
}

export function loadAniListAuth(): AniListAuthState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(ANILIST_AUTH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AniListAuthState>;
    if (!parsed || typeof parsed.token !== 'string' || parsed.token.trim().length < 10) {
      return null;
    }
    return {
      token: parsed.token.trim(),
      user: parsed.user || null,
      connectedAt: parsed.connectedAt || new Date().toISOString().slice(0, 10),
    };
  } catch {
    return null;
  }
}

export function saveAniListAuth(auth: AniListAuthState | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!auth) {
      window.localStorage.removeItem(ANILIST_AUTH_STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(ANILIST_AUTH_STORAGE_KEY, JSON.stringify(auth));
  } catch {
    // Ignore storage quota errors
  }
}

export function mapWatchStatusToAniList(
  status: WatchStatus
): 'CURRENT' | 'COMPLETED' | 'PLANNING' | 'PAUSED' | 'DROPPED' {
  switch (status) {
    case 'watching':
      return 'CURRENT';
    case 'completed':
      return 'COMPLETED';
    case 'paused':
      return 'PAUSED';
    case 'dropped':
      return 'DROPPED';
    case 'planned':
    default:
      return 'PLANNING';
  }
}

const VIEWER_QUERY = `
  query {
    Viewer {
      id
      name
      avatar {
        medium
      }
    }
  }
`;

const SAVE_ENTRY_MUTATION = `
  mutation ($mediaId: Int, $status: MediaListStatus, $progress: Int, $score: Float) {
    SaveMediaListEntry(
      mediaId: $mediaId
      status: $status
      progress: $progress
      score: $score
    ) {
      id
      status
      progress
      score
    }
  }
`;

export async function fetchAniListViewer(token: string): Promise<AniListViewer | null> {
  const cleanToken = token.trim();
  if (!cleanToken) return null;

  try {
    const res = await fetch(ANILIST_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${cleanToken}`,
      },
      body: JSON.stringify({ query: VIEWER_QUERY }),
    });

    if (!res.ok) return null;
    const json = (await res.json()) as {
      data?: { Viewer?: { id: number; name: string; avatar?: { medium?: string | null } | null } | null };
      errors?: unknown[];
    };
    const viewer = json?.data?.Viewer;
    if (!viewer?.id || !viewer?.name) return null;
    return {
      id: viewer.id,
      name: viewer.name,
      avatar: viewer.avatar?.medium || undefined,
    };
  } catch {
    return null;
  }
}

export interface AniListSyncOutcome {
  ok: boolean;
  message: string;
}

export async function syncAniListMediaListEntry(params: {
  token: string;
  mediaId: number;
  status: WatchStatus;
  progress: number;
  score?: number;
}): Promise<AniListSyncOutcome> {
  const cleanToken = params.token.trim();
  if (!cleanToken || !params.mediaId) {
    return { ok: false, message: 'Missing AniList connection.' };
  }

  const variables: Record<string, unknown> = {
    mediaId: params.mediaId,
    status: mapWatchStatusToAniList(params.status),
    progress: Math.max(0, Math.floor(params.progress)),
  };

  if (typeof params.score === 'number' && params.score > 0) {
    variables.score = Number(Math.min(10, Math.max(0, params.score)).toFixed(1));
  }

  try {
    const res = await fetch(ANILIST_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${cleanToken}`,
      },
      body: JSON.stringify({ query: SAVE_ENTRY_MUTATION, variables }),
    });

    if (res.status === 401) {
      return {
        ok: false,
        message: 'AniList token expired — reconnect in Settings.',
      };
    }

    if (res.status === 429) {
      return {
        ok: false,
        message: 'AniList rate limit hit — saved locally.',
      };
    }

    const json = (await res.json().catch(() => null)) as {
      errors?: { message?: string }[];
    } | null;

    if (!res.ok || (json?.errors && json.errors.length > 0)) {
      return {
        ok: false,
        message: json?.errors?.[0]?.message || 'AniList sync failed — saved locally.',
      };
    }

    return {
      ok: true,
      message: `Synced EP ${String(variables.progress).padStart(2, '0')} to AniList`,
    };
  } catch {
    return {
      ok: false,
      message: 'Offline — progress saved locally.',
    };
  }
}
