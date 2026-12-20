import { afterEach, describe, expect, it, vi } from 'vitest';
import { SEED_DATABASE } from '../../data/seedDatabase';
import {
  GIST_JSON_FILENAME,
  GIST_MD_FILENAME,
  createPrivateGist,
  extractRemotePayload,
  fetchGist,
  fetchPublicGistSnapshot,
  hasRemoteConflict,
  mergeRemotePayload,
  updateGist,
} from '../githubSync';

describe('githubSync helpers', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('strips metadataCache while preserving all 55 watched, 43 research, ratings, and notes', () => {
    const payload = extractRemotePayload(SEED_DATABASE);
    expect('metadataCache' in payload).toBe(false);
    expect(payload.watched).toHaveLength(55);
    expect(payload.research).toHaveLength(43);
    expect(payload.watched.find((w) => w.title === 'Kamisama Kiss')?.rating).toBe('9/10');
    expect(payload.watched.find((w) => w.title === 'Violet Evergarden')?.rating).toBe('9.60');
  });

  it('merges remote payload while keeping local metadataCache intact', () => {
    const payload = extractRemotePayload(SEED_DATABASE);
    const modified = {
      ...payload,
      watched: payload.watched.slice(0, 50),
    };
    const merged = mergeRemotePayload(SEED_DATABASE, modified);
    expect(merged.watched).toHaveLength(50);
    expect(Object.keys(merged.metadataCache).length).toBe(
      Object.keys(SEED_DATABASE.metadataCache).length
    );
  });

  it('detects remote conflicts accurately via updated_at comparison', () => {
    expect(hasRemoteConflict(null, '2026-12-20T10:00:00Z')).toBe(false);
    expect(hasRemoteConflict('2026-12-20T10:00:00Z', '2026-12-20T10:00:00Z')).toBe(false);
    expect(hasRemoteConflict('2026-12-20T10:00:00Z', '2026-12-20T10:05:00Z')).toBe(true);
  });

  it('creates a private Gist with JSON and Markdown files', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        id: 'gist123',
        html_url: 'https://gist.github.com/user/gist123',
        updated_at: '2026-12-20T10:00:00Z',
        files: {},
      }),
    });
    vi.stubGlobal('fetch', mockFetch);

    const result = await createPrivateGist('ghp_test', SEED_DATABASE);
    expect(result.gistId).toBe('gist123');
    expect(result.updatedAt).toBe('2026-12-20T10:00:00Z');

    const [, init] = mockFetch.mock.calls[0];
    const body = JSON.parse(init.body);
    expect(body.public).toBe(false);
    expect(body.files[GIST_JSON_FILENAME].content).toContain('"Kamisama Kiss"');
    expect(body.files[GIST_MD_FILENAME].content).toContain('# PART 1 – ENTIRE WATCHED LIST');
  });

  it('fetches and updates Gist and surfaces clean 401/404 errors', async () => {
    const payload = extractRemotePayload(SEED_DATABASE);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          id: 'gist123',
          html_url: 'https://gist.github.com/user/gist123',
          updated_at: '2026-12-20T10:02:00Z',
          files: {
            [GIST_JSON_FILENAME]: { content: JSON.stringify(payload) },
          },
        }),
      })
    );

    const fetched = await fetchGist({ token: 'ghp_test', gistId: 'gist123' });
    expect(fetched.state.watched).toHaveLength(55);
    expect(fetched.remoteUpdatedAt).toBe('2026-12-20T10:02:00Z');

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          id: 'gist123',
          html_url: 'https://gist.github.com/user/gist123',
          updated_at: '2026-12-20T10:05:00Z',
          files: {},
        }),
      })
    );
    const updated = await updateGist({ token: 'ghp_test', gistId: 'gist123' }, SEED_DATABASE);
    expect(updated.updatedAt).toBe('2026-12-20T10:05:00Z');

    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce({ ok: false, status: 401 }));
    await expect(fetchGist({ token: 'bad', gistId: 'gist123' })).rejects.toThrow(/401/);

    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce({ ok: false, status: 404 }));
    await expect(fetchGist({ token: 'ok', gistId: 'missing' })).rejects.toThrow(/404/);
  });

  it('fetches public read-only Gist snapshot without an Authorization header', async () => {
    const payload = extractRemotePayload(SEED_DATABASE);
    const mockFetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      text: async () => JSON.stringify(payload),
    });
    vi.stubGlobal('fetch', mockFetch);

    const snapshot = await fetchPublicGistSnapshot('ArvindKumar298', 'gist123');
    expect(snapshot.watched).toHaveLength(55);
    expect(snapshot.research).toHaveLength(43);

    const [url, init] = mockFetch.mock.calls[0];
    expect(url).toContain('https://gist.githubusercontent.com/ArvindKumar298/gist123/raw/');
    expect(init.headers).toBeUndefined();
    expect(init.cache).toBe('no-store');
  });
});
