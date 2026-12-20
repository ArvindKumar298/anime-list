import type { DatabaseState } from '../types/anime';
import { exportDatabaseToMarkdown } from '../utils/markdownExport';

export const SYNC_CONFIG_KEY = 'master_anime_db_github_sync_v1';
export const GIST_JSON_FILENAME = 'master-anime-database.json';
export const GIST_MD_FILENAME = 'MASTER_ANIME_DATABASE.md';
export const PUBLIC_GIST_ID = '313421a7bcb416e3be3dd6ad10ca78dc';
export const PUBLIC_GIST_OWNER = 'ArvindKumar298';
const GITHUB_API_BASE = 'https://api.github.com';

export interface GitHubSyncConfig {
  token: string;
  gistId: string;
  gistUrl?: string;
  lastSyncedAt: string | null; // GitHub Gist updated_at ISO string
  autoSync: boolean;
}

export type SyncStatus = 'disconnected' | 'idle' | 'syncing' | 'unsynced' | 'conflict' | 'error';

export interface RemoteDatabasePayload {
  version: number;
  lastUpdated: string;
  lastStatusCheck: string;
  watched: DatabaseState['watched'];
  research: DatabaseState['research'];
  movements: DatabaseState['movements'];
  reconciliationLog: DatabaseState['reconciliationLog'];
}

export interface GistFetchResult {
  state: RemoteDatabasePayload;
  remoteUpdatedAt: string;
  htmlUrl: string;
}

interface GitHubGistFile {
  content?: string;
  truncated?: boolean;
  raw_url?: string;
}

interface GitHubGistResponse {
  id: string;
  html_url: string;
  updated_at: string;
  files: Record<string, GitHubGistFile | undefined>;
}

export function loadSyncConfig(): GitHubSyncConfig | null {
  try {
    const raw = localStorage.getItem(SYNC_CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GitHubSyncConfig>;
    if (!parsed.token || !parsed.gistId) return null;
    return {
      token: parsed.token,
      gistId: parsed.gistId,
      gistUrl: parsed.gistUrl,
      lastSyncedAt: parsed.lastSyncedAt ?? null,
      autoSync: parsed.autoSync !== false,
    };
  } catch {
    return null;
  }
}

export function saveSyncConfig(config: GitHubSyncConfig): void {
  localStorage.setItem(SYNC_CONFIG_KEY, JSON.stringify(config));
}

export function clearSyncConfig(): void {
  localStorage.removeItem(SYNC_CONFIG_KEY);
}

/**
 * Strips metadataCache (posters & wallpapers already bundled in seedArtwork.json)
 * so the private Gist stays compact (~15 KB) and syncs fast on mobile.
 */
export function extractRemotePayload(state: DatabaseState): RemoteDatabasePayload {
  return {
    version: state.version,
    lastUpdated: state.lastUpdated,
    lastStatusCheck: state.lastStatusCheck,
    watched: state.watched,
    research: state.research,
    movements: state.movements,
    reconciliationLog: state.reconciliationLog,
  };
}

export function mergeRemotePayload(
  local: DatabaseState,
  remote: RemoteDatabasePayload
): DatabaseState {
  return {
    version: remote.version ?? local.version,
    lastUpdated: remote.lastUpdated ?? local.lastUpdated,
    lastStatusCheck: remote.lastStatusCheck ?? local.lastStatusCheck,
    watched: remote.watched,
    research: remote.research,
    movements: Array.isArray(remote.movements) ? remote.movements : [],
    reconciliationLog: Array.isArray(remote.reconciliationLog)
      ? remote.reconciliationLog
      : local.reconciliationLog,
    metadataCache: local.metadataCache,
  };
}

function buildHeaders(token: string): HeadersInit {
  return {
    Authorization: `Bearer ${token.trim()}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
}

function mapGitHubError(status: number, fallback: string): Error {
  if (status === 401) {
    return new Error('Invalid or expired GitHub token (401). Ensure it has "gist" permission.');
  }
  if (status === 403) {
    return new Error('GitHub access denied or rate limited (403). Check token "gist" scope.');
  }
  if (status === 404) {
    return new Error('Gist not found (404). Double-check the Gist ID and token scope.');
  }
  return new Error(fallback || `GitHub API error (HTTP ${status})`);
}

function validateRemotePayload(raw: string): RemoteDatabasePayload {
  const parsed = JSON.parse(raw) as Partial<RemoteDatabasePayload>;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Remote Gist JSON is invalid.');
  }
  if (!Array.isArray(parsed.watched) || !Array.isArray(parsed.research)) {
    throw new Error('Remote Gist JSON must contain "watched" and "research" arrays.');
  }
  return {
    version: typeof parsed.version === 'number' ? parsed.version : 1,
    lastUpdated: parsed.lastUpdated ?? new Date().toISOString().slice(0, 10),
    lastStatusCheck: parsed.lastStatusCheck ?? new Date().toISOString().slice(0, 10),
    watched: parsed.watched,
    research: parsed.research,
    movements: Array.isArray(parsed.movements) ? parsed.movements : [],
    reconciliationLog: Array.isArray(parsed.reconciliationLog) ? parsed.reconciliationLog : [],
  };
}

export async function createPrivateGist(
  token: string,
  state: DatabaseState
): Promise<{ gistId: string; htmlUrl: string; updatedAt: string }> {
  const payload = extractRemotePayload(state);
  const res = await fetch(`${GITHUB_API_BASE}/gists`, {
    method: 'POST',
    headers: buildHeaders(token),
    body: JSON.stringify({
      description: 'Master Anime Database – Personal Tracking System (Private Sync)',
      public: false,
      files: {
        [GIST_JSON_FILENAME]: {
          content: JSON.stringify(payload, null, 2),
        },
        [GIST_MD_FILENAME]: {
          content: exportDatabaseToMarkdown(state),
        },
      },
    }),
  });

  if (!res.ok) {
    throw mapGitHubError(res.status, `Failed to create private Gist (HTTP ${res.status}).`);
  }

  const data = (await res.json()) as GitHubGistResponse;
  return {
    gistId: data.id,
    htmlUrl: data.html_url,
    updatedAt: data.updated_at,
  };
}

export async function fetchGist(
  config: Pick<GitHubSyncConfig, 'token' | 'gistId'>
): Promise<GistFetchResult> {
  const res = await fetch(`${GITHUB_API_BASE}/gists/${encodeURIComponent(config.gistId.trim())}`, {
    method: 'GET',
    headers: buildHeaders(config.token),
  });

  if (!res.ok) {
    throw mapGitHubError(res.status, `Failed to fetch Gist (HTTP ${res.status}).`);
  }

  const data = (await res.json()) as GitHubGistResponse;
  const file = data.files[GIST_JSON_FILENAME];
  if (!file) {
    throw new Error(`Gist is missing "${GIST_JSON_FILENAME}".`);
  }

  let content = file.content ?? '';
  if (file.truncated && file.raw_url) {
    const rawRes = await fetch(file.raw_url, {
      headers: { Authorization: `Bearer ${config.token.trim()}` },
    });
    if (!rawRes.ok) {
      throw mapGitHubError(rawRes.status, 'Failed to read full truncated Gist file.');
    }
    content = await rawRes.text();
  }

  return {
    state: validateRemotePayload(content),
    remoteUpdatedAt: data.updated_at,
    htmlUrl: data.html_url,
  };
}

export async function updateGist(
  config: Pick<GitHubSyncConfig, 'token' | 'gistId'>,
  state: DatabaseState
): Promise<{ updatedAt: string; htmlUrl: string }> {
  const payload = extractRemotePayload(state);
  const res = await fetch(`${GITHUB_API_BASE}/gists/${encodeURIComponent(config.gistId.trim())}`, {
    method: 'PATCH',
    headers: buildHeaders(config.token),
    body: JSON.stringify({
      files: {
        [GIST_JSON_FILENAME]: {
          content: JSON.stringify(payload, null, 2),
        },
        [GIST_MD_FILENAME]: {
          content: exportDatabaseToMarkdown(state),
        },
      },
    }),
  });

  if (!res.ok) {
    throw mapGitHubError(res.status, `Failed to update Gist (HTTP ${res.status}).`);
  }

  const data = (await res.json()) as GitHubGistResponse;
  return {
    updatedAt: data.updated_at,
    htmlUrl: data.html_url,
  };
}

/**
 * Fetches the latest read-only database snapshot for public visitors (no token required).
 * Uses gist.githubusercontent.com raw endpoint with cache-busting query string.
 */
export async function fetchPublicGistSnapshot(
  owner: string = PUBLIC_GIST_OWNER,
  gistId: string = PUBLIC_GIST_ID
): Promise<RemoteDatabasePayload> {
  const url = `https://gist.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(gistId)}/raw/${encodeURIComponent(GIST_JSON_FILENAME)}?t=${Date.now()}`;
  const res = await fetch(url, { method: 'GET', cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Could not load live public list (HTTP ${res.status}).`);
  }
  const text = await res.text();
  return validateRemotePayload(text);
}

/**
 * Checks whether the remote Gist has diverged from our last known synced timestamp.
 */
export function hasRemoteConflict(
  lastSyncedAt: string | null,
  remoteUpdatedAt: string
): boolean {
  if (!lastSyncedAt) return false;
  return remoteUpdatedAt !== lastSyncedAt;
}
