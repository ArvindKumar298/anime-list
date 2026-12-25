import { CheckCircle2, Loader2, Square } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AddAnimeModal } from './components/AddAnimeModal';
import { AnimeDrawer } from './components/AnimeDrawer';
import { AuditView } from './components/AuditView';
import { Header } from './components/Header';
import { NavTabs } from './components/NavTabs';
import { ResearchView } from './components/ResearchView';
import { StatusBoardView } from './components/StatusBoardView';
import { SyncDrawer } from './components/SyncDrawer';
import { WatchedView } from './components/WatchedView';
import { delay, fetchFullMetadata } from './services/animeApi';
import {
  clearSyncConfig,
  createPrivateGist,
  fetchGist,
  fetchPublicGistSnapshot,
  hasRemoteConflict,
  loadSyncConfig,
  mergeRemotePayload,
  saveSyncConfig,
  updateGist,
  type GitHubSyncConfig,
  type RemoteDatabasePayload,
  type SyncStatus,
} from './services/githubSync';
import { DatabaseProvider, useDatabase } from './state/useDatabase';
import type { ActiveTab, ResearchAnime, WatchedAnime } from './types/anime';
import { normalizeKey, runDatabaseAudit } from './utils/animeRules';
import {
  downloadFile,
  exportDatabaseToJson,
  exportDatabaseToMarkdown,
  parseImportedJson,
} from './utils/markdownExport';

const THEME_KEY = 'master_anime_db_theme';

function Dashboard() {
  const { state, dispatch, getMetadata, mutationVersion } = useDatabase();
  const [activeTab, setActiveTab] = useState<ActiveTab>('watched');
  const [search, setSearch] = useState('');
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      return saved === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  const [drawerTarget, setDrawerTarget] = useState<
    | { list: 'watched'; id: string }
    | { list: 'research'; id: string }
    | null
  >(null);
  const [addOpen, setAddOpen] = useState(false);
  const [moveFromResearch, setMoveFromResearch] = useState<ResearchAnime | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [syncOpen, setSyncOpen] = useState(false);
  const [syncConfig, setSyncConfig] = useState<GitHubSyncConfig | null>(() => loadSyncConfig());
  const isOwner = Boolean(syncConfig);
  const readOnly = !isOwner;
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() =>
    loadSyncConfig() ? 'idle' : 'disconnected'
  );
  const [syncError, setSyncError] = useState<string | null>(null);
  const [conflictRemote, setConflictRemote] = useState<{
    payload: RemoteDatabasePayload;
    remoteUpdatedAt: string;
    htmlUrl: string;
  } | null>(null);
  const dirtyRef = useRef(false);
  const stateRef = useRef(state);
  stateRef.current = state;
  const syncConfigRef = useRef(syncConfig);
  syncConfigRef.current = syncConfig;

  const [fetchProgress, setFetchProgress] = useState<{
    done: number;
    total: number;
    current: string;
    failed: number;
  } | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDrawerTarget(null);
        setAddOpen(false);
        setMoveFromResearch(null);
        setSyncOpen(false);
        return;
      }
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const missingTitles = useMemo(() => {
    const all = [...state.watched.map((w) => w.title), ...state.research.map((r) => r.title)];
    return all.filter((t) => !state.metadataCache[normalizeKey(t)]?.coverImage);
  }, [state.watched, state.research, state.metadataCache]);

  const autoTriedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (fetchProgress) return;
    const pending = missingTitles.filter((t) => !autoTriedRef.current.has(normalizeKey(t))).slice(0, 15);
    if (pending.length === 0) return;

    const controller = new AbortController();
    (async () => {
      for (const title of pending) {
        if (controller.signal.aborted) break;
        autoTriedRef.current.add(normalizeKey(title));
        try {
          const meta = await fetchFullMetadata(title, {
            includeJikan: false,
            signal: controller.signal,
          });
          dispatch({ type: 'CACHE_METADATA', payload: { title, metadata: meta } });
        } catch {
          // Silently skip; user can retry manually if rate-limited
        }
        await delay(750);
      }
    })();

    return () => controller.abort();
  }, [missingTitles, fetchProgress]);

  const flagCount = useMemo(() => {
    return runDatabaseAudit(state).verificationItems.length;
  }, [state]);

  const resolvedDrawerTarget = useMemo(() => {
    if (!drawerTarget) return null;
    if (drawerTarget.list === 'watched') {
      const item = state.watched.find((w) => w.id === drawerTarget.id);
      return item ? { list: 'watched' as const, item } : null;
    }
    const item = state.research.find((r) => r.id === drawerTarget.id);
    return item ? { list: 'research' as const, item } : null;
  }, [drawerTarget, state.watched, state.research]);

  const handleFetchMissingArt = async () => {
    if (missingTitles.length === 0 || fetchProgress) return;
    const controller = new AbortController();
    abortRef.current = controller;

    let done = 0;
    let failed = 0;
    const total = missingTitles.length;
    setFetchProgress({ done: 0, total, current: missingTitles[0], failed: 0 });

    for (const title of missingTitles) {
      if (controller.signal.aborted) break;
      setFetchProgress({ done, total, current: title, failed });
      try {
        // Use AniList only during batch fetch for speed & polite rate limiting
        const meta = await fetchFullMetadata(title, {
          includeJikan: false,
          signal: controller.signal,
        });
        dispatch({ type: 'CACHE_METADATA', payload: { title, metadata: meta } });
      } catch (err) {
        if (controller.signal.aborted) break;
        failed += 1;
        // Back off slightly if rate-limited
        if (err instanceof Error && err.message.includes('429')) {
          await delay(2500);
        }
      }
      done += 1;
      setFetchProgress({ done, total, current: title, failed });
      await delay(750);
    }

    abortRef.current = null;
    setFetchProgress(null);
    showToast(
      controller.signal.aborted
        ? `Poster fetch stopped (${done - failed} cached)`
        : `Fetched art for ${done - failed}/${total} titles`
    );
  };

  const handleExportMarkdown = () => {
    const md = exportDatabaseToMarkdown(state);
    downloadFile('MASTER_ANIME_DATABASE.md', md, 'text/markdown;charset=utf-8');
    showToast('Exported MASTER_ANIME_DATABASE.md');
  };

  const handleExportJson = () => {
    const json = exportDatabaseToJson(state);
    downloadFile('master-anime-database-backup.json', json, 'application/json;charset=utf-8');
    showToast('Exported JSON backup');
  };

  const handleImportJson = (raw: string) => {
    const next = parseImportedJson(raw);
    dispatch({ type: 'IMPORT_DATABASE', payload: next });
    showToast(`Imported ${next.watched.length} watched & ${next.research.length} research titles`);
  };

  const handlePull = useCallback(
    async (opts?: { silent?: boolean }) => {
      const cfg = syncConfigRef.current;
      if (!cfg) return;
      setSyncStatus('syncing');
      setSyncError(null);
      try {
        const res = await fetchGist(cfg);
        if (dirtyRef.current && hasRemoteConflict(cfg.lastSyncedAt, res.remoteUpdatedAt)) {
          setConflictRemote({
            payload: res.state,
            remoteUpdatedAt: res.remoteUpdatedAt,
            htmlUrl: res.htmlUrl,
          });
          setSyncStatus('conflict');
          if (!opts?.silent) setSyncOpen(true);
          return;
        }
        const merged = mergeRemotePayload(stateRef.current, res.state);
        dispatch({ type: 'APPLY_REMOTE_STATE', payload: merged });
        const nextCfg: GitHubSyncConfig = {
          ...cfg,
          gistUrl: res.htmlUrl,
          lastSyncedAt: res.remoteUpdatedAt,
        };
        saveSyncConfig(nextCfg);
        setSyncConfig(nextCfg);
        dirtyRef.current = false;
        setConflictRemote(null);
        setSyncStatus('idle');
        if (!opts?.silent) showToast('Pulled latest database from GitHub');
      } catch (err) {
        setSyncError(err instanceof Error ? err.message : 'Failed to pull from GitHub.');
        setSyncStatus('error');
      }
    },
    [dispatch, showToast]
  );

  const handlePush = useCallback(
    async (opts?: { force?: boolean; silent?: boolean }) => {
      const cfg = syncConfigRef.current;
      if (!cfg) return;
      setSyncStatus('syncing');
      setSyncError(null);
      try {
        if (!opts?.force) {
          const remoteCheck = await fetchGist(cfg);
          if (hasRemoteConflict(cfg.lastSyncedAt, remoteCheck.remoteUpdatedAt)) {
            setConflictRemote({
              payload: remoteCheck.state,
              remoteUpdatedAt: remoteCheck.remoteUpdatedAt,
              htmlUrl: remoteCheck.htmlUrl,
            });
            setSyncStatus('conflict');
            setSyncOpen(true);
            return;
          }
        }
        const updated = await updateGist(cfg, stateRef.current);
        const nextCfg: GitHubSyncConfig = {
          ...cfg,
          gistUrl: updated.htmlUrl,
          lastSyncedAt: updated.updatedAt,
        };
        saveSyncConfig(nextCfg);
        setSyncConfig(nextCfg);
        dirtyRef.current = false;
        setConflictRemote(null);
        setSyncStatus('idle');
        if (!opts?.silent) showToast('Synced changes to private GitHub Gist');
      } catch (err) {
        setSyncError(err instanceof Error ? err.message : 'Failed to push to GitHub.');
        setSyncStatus('error');
      }
    },
    [showToast]
  );

  // Auto-pull once on initial load:
  // - Owner (token connected + autoSync): authenticated pull from Gist API
  // - Public visitors (no token): read-only live snapshot from raw Gist URL
  useEffect(() => {
    const cfg = syncConfigRef.current;
    if (cfg) {
      if (cfg.autoSync) {
        void handlePull({ silent: true });
      }
      return;
    }

    let cancelled = false;
    void fetchPublicGistSnapshot()
      .then((payload) => {
        if (cancelled) return;
        const merged = mergeRemotePayload(stateRef.current, payload);
        dispatch({ type: 'APPLY_REMOTE_STATE', payload: merged });
      })
      .catch(() => {
        // Offline or unreachable — keep bundled seed/local copy silently
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Mark unsynced & debounce auto-push on real database edits
  useEffect(() => {
    if (mutationVersion === 0) return;
    const cfg = syncConfigRef.current;
    if (!cfg) return;
    dirtyRef.current = true;
    setSyncStatus('unsynced');
    if (!cfg.autoSync) return;
    const timer = setTimeout(() => {
      void handlePush({ silent: true });
    }, 2000);
    return () => clearTimeout(timer);
  }, [mutationVersion, handlePush]);

  const handleCreateGist = async (token: string) => {
    setSyncStatus('syncing');
    setSyncError(null);
    try {
      const created = await createPrivateGist(token, stateRef.current);
      const nextCfg: GitHubSyncConfig = {
        token,
        gistId: created.gistId,
        gistUrl: created.htmlUrl,
        lastSyncedAt: created.updatedAt,
        autoSync: true,
      };
      saveSyncConfig(nextCfg);
      setSyncConfig(nextCfg);
      dirtyRef.current = false;
      setSyncStatus('idle');
      showToast('Created private GitHub Gist & synced');
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Could not create private Gist.');
      setSyncStatus('error');
    }
  };

  const handleConnectExisting = async (token: string, gistId: string) => {
    setSyncStatus('syncing');
    setSyncError(null);
    try {
      const res = await fetchGist({ token, gistId });
      const merged = mergeRemotePayload(stateRef.current, res.state);
      dispatch({ type: 'APPLY_REMOTE_STATE', payload: merged });
      const nextCfg: GitHubSyncConfig = {
        token,
        gistId: gistId.trim(),
        gistUrl: res.htmlUrl,
        lastSyncedAt: res.remoteUpdatedAt,
        autoSync: true,
      };
      saveSyncConfig(nextCfg);
      setSyncConfig(nextCfg);
      dirtyRef.current = false;
      setConflictRemote(null);
      setSyncStatus('idle');
      showToast(`Connected & synced (${res.state.watched.length} watched)`);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Could not connect to Gist.');
      setSyncStatus('error');
    }
  };

  const handleResolveUseRemote = () => {
    if (!conflictRemote || !syncConfig) return;
    const merged = mergeRemotePayload(stateRef.current, conflictRemote.payload);
    dispatch({ type: 'APPLY_REMOTE_STATE', payload: merged });
    const nextCfg: GitHubSyncConfig = {
      ...syncConfig,
      gistUrl: conflictRemote.htmlUrl,
      lastSyncedAt: conflictRemote.remoteUpdatedAt,
    };
    saveSyncConfig(nextCfg);
    setSyncConfig(nextCfg);
    dirtyRef.current = false;
    setConflictRemote(null);
    setSyncStatus('idle');
    showToast('Loaded GitHub version');
  };

  const handleDisconnectSync = () => {
    clearSyncConfig();
    setSyncConfig(null);
    setConflictRemote(null);
    setSyncError(null);
    dirtyRef.current = false;
    setSyncStatus('disconnected');
    showToast('Disconnected GitHub Sync on this device');
  };

  const handleOpenWatched = (w: WatchedAnime) =>
    setDrawerTarget({ list: 'watched', id: w.id });

  const handleOpenResearch = (r: ResearchAnime) =>
    setDrawerTarget({ list: 'research', id: r.id });

  return (
    <div className="app-shell">
      <Header
        watchedCount={state.watched.length}
        researchCount={state.research.length}
        lastStatusCheck={state.lastStatusCheck}
        search={search}
        onSearchChange={setSearch}
        searchRef={searchRef}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        onOpenAdd={() => {
          if (!isOwner) return;
          setMoveFromResearch(null);
          setAddOpen(true);
        }}
        onExportMarkdown={handleExportMarkdown}
        onExportJson={handleExportJson}
        onFetchMissingArt={handleFetchMissingArt}
        isFetchingArt={Boolean(fetchProgress)}
        missingArtCount={missingTitles.length}
        syncStatus={syncStatus}
        onOpenSync={() => setSyncOpen(true)}
        readOnly={readOnly}
      />

      <NavTabs
        active={activeTab}
        onChange={setActiveTab}
        watchedCount={state.watched.length}
        researchCount={state.research.length}
        flagCount={flagCount}
      />

      <main className="main-content">
        {fetchProgress && (
          <div className="fetch-banner" role="status" aria-live="polite">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Loader2 size={15} className="spin" color="var(--accent)" />
              <span>
                Fetching posters via AniList ({fetchProgress.done}/{fetchProgress.total}):{' '}
                <strong>{fetchProgress.current}</strong>
                {fetchProgress.failed > 0 && (
                  <span className="cell-muted"> · {fetchProgress.failed} skipped</span>
                )}
              </span>
            </div>
            <div className="progress-track">
              <div
                className="progress-fill"
                style={{ width: `${(fetchProgress.done / Math.max(1, fetchProgress.total)) * 100}%` }}
              />
            </div>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => abortRef.current?.abort()}
            >
              <Square size={11} fill="currentColor" />
              Stop
            </button>
          </div>
        )}

        {activeTab === 'watched' && (
          <WatchedView
            watched={state.watched}
            search={search}
            getMetadata={getMetadata}
            onOpenAnime={handleOpenWatched}
            onQuickRatingChange={(id, rating) => {
              if (readOnly) return;
              dispatch({
                type: 'UPDATE_WATCHED',
                payload: { id, patch: { rating: rating || null } },
              });
              showToast('Personal rating updated');
            }}
            readOnly={readOnly}
          />
        )}

        {activeTab === 'status' && (
          <StatusBoardView
            watched={state.watched}
            lastStatusCheck={state.lastStatusCheck}
            search={search}
            getMetadata={getMetadata}
            onOpenAnime={handleOpenWatched}
          />
        )}

        {activeTab === 'research' && (
          <ResearchView
            research={state.research}
            search={search}
            getMetadata={getMetadata}
            onOpenResearch={handleOpenResearch}
            onMarkWatched={(item) => {
              if (readOnly) return;
              setMoveFromResearch(item);
              setAddOpen(true);
            }}
            readOnly={readOnly}
          />
        )}

        {activeTab === 'audit' && (
          <AuditView
            state={state}
            onSortAll={() => {
              dispatch({ type: 'SORT_ALL_AZ' });
              showToast('All lists sorted strictly A–Z');
            }}
            onExportMarkdown={handleExportMarkdown}
            onExportJson={handleExportJson}
            onImportJson={handleImportJson}
            onClearCache={() => {
              dispatch({ type: 'CLEAR_METADATA_CACHE' });
              showToast('Cleared cached poster metadata');
            }}
            onResetSeed={() => {
              dispatch({ type: 'RESET_TO_SEED' });
              showToast('Reset database to 20 Dec 2026 seed');
            }}
            onOpenById={(list, id) => setDrawerTarget({ list, id })}
            readOnly={readOnly}
          />
        )}
      </main>

      <AnimeDrawer
        target={resolvedDrawerTarget}
        metadata={resolvedDrawerTarget ? getMetadata(resolvedDrawerTarget.item.title) : undefined}
        onClose={() => setDrawerTarget(null)}
        onSaveWatched={(id, patch, statusChange) => {
          dispatch({ type: 'UPDATE_WATCHED', payload: { id, patch } });
          if (statusChange) {
            dispatch({
              type: 'CHANGE_STATUS',
              payload: {
                id,
                to: statusChange.to,
                reason: statusChange.reason,
                statusNote: patch.statusNote,
                continuation: patch.continuation,
              },
            });
          }
        }}
        onDeleteWatched={(id) => dispatch({ type: 'DELETE_WATCHED', payload: { id } })}
        onSaveResearch={(id, patch) =>
          dispatch({ type: 'UPDATE_RESEARCH', payload: { id, patch } })
        }
        onDeleteResearch={(id) => dispatch({ type: 'DELETE_RESEARCH', payload: { id } })}
        onMoveResearchToWatched={(item) => {
          setDrawerTarget(null);
          setMoveFromResearch(item);
          setAddOpen(true);
        }}
        onCacheMetadata={(title, metadata) =>
          dispatch({ type: 'CACHE_METADATA', payload: { title, metadata } })
        }
        onToast={showToast}
        readOnly={readOnly}
      />

      <AddAnimeModal
        open={isOwner && addOpen}
        state={state}
        moveFromResearch={moveFromResearch}
        onClose={() => {
          setAddOpen(false);
          setMoveFromResearch(null);
        }}
        onAddWatched={(payload) => {
          dispatch({ type: 'ADD_WATCHED', payload });
          showToast(`Added ${payload.title} to Watched List`);
        }}
        onAddResearch={(payload) => {
          dispatch({ type: 'ADD_RESEARCH', payload });
          showToast(`Added ${payload.title} to Research List`);
        }}
        onConfirmMove={(payload) => {
          dispatch({ type: 'MOVE_RESEARCH_TO_WATCHED', payload });
          showToast('Moved from Research → Watched & Status Board');
        }}
      />

      <SyncDrawer
        open={syncOpen}
        config={syncConfig}
        status={syncStatus}
        error={syncError}
        localWatchedCount={state.watched.length}
        localResearchCount={state.research.length}
        conflictRemote={conflictRemote?.payload ?? null}
        onClose={() => setSyncOpen(false)}
        onCreateGist={handleCreateGist}
        onConnectExisting={handleConnectExisting}
        onPushNow={() => handlePush()}
        onPullNow={() => handlePull()}
        onToggleAutoSync={(enabled) => {
          if (!syncConfig) return;
          const next = { ...syncConfig, autoSync: enabled };
          saveSyncConfig(next);
          setSyncConfig(next);
        }}
        onDisconnect={handleDisconnectSync}
        onResolveUseRemote={handleResolveUseRemote}
        onResolveOverwriteRemote={() => handlePush({ force: true })}
        onDownloadLocalBackup={handleExportJson}
      />

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          <CheckCircle2 size={16} color="var(--status-completed)" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}

export function App() {
  return (
    <DatabaseProvider>
      <Dashboard />
    </DatabaseProvider>
  );
}
export default App;
