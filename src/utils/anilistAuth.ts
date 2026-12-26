import type { AniListAuthState, AniListViewer, WatchStatus } from '../types';

export const ANILIST_AUTH_STORAGE_KEY = 'kiseki_anilist_auth_v1';
export const ANILIST_OAUTH_STATE_STORAGE_KEY = 'kiseki_anilist_oauth_state_v1';
const ANILIST_ENDPOINT = 'https://graphql.anilist.co';
const ANILIST_AUTH_AUTHORIZE_URL = 'https://anilist.co/api/v2/oauth/authorize';

export interface AniListOAuthCallback {
  token: string;
  state: string | null;
  expiresInSeconds: number | null;
  expiresAt: number | null;
}

export function getEffectiveAniListClientId(settingsClientId?: string): string {
  const fromSettings = (settingsClientId || '').trim();
  if (fromSettings) return fromSettings;
  if (typeof import.meta !== 'undefined' && import.meta.env?.VITE_ANILIST_CLIENT_ID) {
    return String(import.meta.env.VITE_ANILIST_CLIENT_ID).trim();
  }
  return '';
}

export function generateOAuthState(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    globalThis.crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return `${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 18)}`;
}

export function saveOAuthState(state: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(ANILIST_OAUTH_STATE_STORAGE_KEY, state);
  } catch {
    // Ignore storage restrictions
  }
}

export function consumeOAuthState(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const stored = window.sessionStorage.getItem(ANILIST_OAUTH_STATE_STORAGE_KEY);
    window.sessionStorage.removeItem(ANILIST_OAUTH_STATE_STORAGE_KEY);
    return stored && stored.trim().length > 0 ? stored.trim() : null;
  } catch {
    return null;
  }
}

export function validateOAuthState(
  expectedState: string | null | undefined,
  receivedState: string | null | undefined
): boolean {
  if (!expectedState || !receivedState) return false;
  const expected = expectedState.trim();
  const received = receivedState.trim();
  if (!expected || expected.length !== received.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i += 1) {
    diff |= expected.charCodeAt(i) ^ received.charCodeAt(i);
  }
  return diff === 0;
}

export function buildAniListOAuthUrl(clientId: string, state?: string): string | null {
  const clean = clientId.trim();
  if (!/^\d+$/.test(clean)) return null;
  const base = `${ANILIST_AUTH_AUTHORIZE_URL}?client_id=${encodeURIComponent(clean)}&response_type=token`;
  if (state && state.trim().length > 0) {
    return `${base}&state=${encodeURIComponent(state.trim())}`;
  }
  return base;
}

export function extractOAuthCallbackFromHash(
  hash: string,
  nowMs = Date.now()
): AniListOAuthCallback | null {
  if (!hash || !hash.includes('access_token=')) return null;
  const cleaned = hash.startsWith('#') ? hash.slice(1) : hash;
  const params = new URLSearchParams(cleaned);
  const token = params.get('access_token')?.trim();
  if (!token || token.length < 10) return null;

  const rawState = params.get('state')?.trim();
  const rawExpiresIn = params.get('expires_in')?.trim();
  const parsedExpiresIn =
    rawExpiresIn && /^\d+$/.test(rawExpiresIn) ? Number.parseInt(rawExpiresIn, 10) : null;
  const expiresInSeconds =
    parsedExpiresIn !== null && Number.isFinite(parsedExpiresIn) && parsedExpiresIn > 0
      ? parsedExpiresIn
      : null;

  return {
    token,
    state: rawState && rawState.length > 0 ? rawState : null,
    expiresInSeconds,
    expiresAt: expiresInSeconds !== null ? nowMs + expiresInSeconds * 1000 : null,
  };
}

export function extractAccessTokenFromHash(hash: string): string | null {
  return extractOAuthCallbackFromHash(hash)?.token ?? null;
}

export function isAniListAuthExpired(
  auth: Pick<AniListAuthState, 'expiresAt'> | null | undefined,
  nowMs = Date.now()
): boolean {
  if (!auth || typeof auth.expiresAt !== 'number' || !Number.isFinite(auth.expiresAt)) {
    return false;
  }
  return nowMs >= auth.expiresAt;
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
    const expiresAt =
      typeof parsed.expiresAt === 'number' && Number.isFinite(parsed.expiresAt)
        ? parsed.expiresAt
        : undefined;
    return {
      token: parsed.token.trim(),
      user: parsed.user || null,
      connectedAt: parsed.connectedAt || new Date().toISOString().slice(0, 10),
      expiresAt,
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
