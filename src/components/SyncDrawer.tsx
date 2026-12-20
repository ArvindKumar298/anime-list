import {
  AlertTriangle,
  Check,
  Cloud,
  CloudOff,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type {
  GitHubSyncConfig,
  RemoteDatabasePayload,
  SyncStatus,
} from '../services/githubSync';

interface SyncDrawerProps {
  open: boolean;
  config: GitHubSyncConfig | null;
  status: SyncStatus;
  error: string | null;
  localWatchedCount: number;
  localResearchCount: number;
  conflictRemote: RemoteDatabasePayload | null;
  onClose: () => void;
  onCreateGist: (token: string) => Promise<void>;
  onConnectExisting: (token: string, gistId: string) => Promise<void>;
  onPushNow: () => Promise<void>;
  onPullNow: () => Promise<void>;
  onToggleAutoSync: (enabled: boolean) => void;
  onDisconnect: () => void;
  onResolveUseRemote: () => void;
  onResolveOverwriteRemote: () => Promise<void>;
  onDownloadLocalBackup: () => void;
}

function formatSyncTime(iso: string | null): string {
  if (!iso) return 'Never';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function statusBadgeMeta(status: SyncStatus): { label: string; className: string } {
  switch (status) {
    case 'idle':
      return { label: 'Synced', className: 'status-completed' };
    case 'syncing':
      return { label: 'Syncing…', className: 'status-continuation_announced' };
    case 'unsynced':
      return { label: 'Unsynced changes', className: 'status-released_2026' };
    case 'conflict':
      return { label: 'Conflict detected', className: 'status-needs_verification' };
    case 'error':
      return { label: 'Sync error', className: 'status-needs_verification' };
    default:
      return { label: 'Not connected', className: 'status-waiting_dormant' };
  }
}

export function SyncDrawer({
  open,
  config,
  status,
  error,
  localWatchedCount,
  localResearchCount,
  conflictRemote,
  onClose,
  onCreateGist,
  onConnectExisting,
  onPushNow,
  onPullNow,
  onToggleAutoSync,
  onDisconnect,
  onResolveUseRemote,
  onResolveOverwriteRemote,
  onDownloadLocalBackup,
}: SyncDrawerProps) {
  const [token, setToken] = useState('');
  const [gistId, setGistId] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);

  if (!open) return null;

  const badge = statusBadgeMeta(status);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token.trim()) return;
    setBusy(true);
    try {
      await onCreateGist(token.trim());
      setToken('');
      setGistId('');
    } finally {
      setBusy(false);
    }
  };

  const handleConnect = async () => {
    if (!token.trim() || !gistId.trim()) return;
    setBusy(true);
    try {
      await onConnectExisting(token.trim(), gistId.trim());
      setToken('');
      setGistId('');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyId = async () => {
    if (!config?.gistId) return;
    try {
      await navigator.clipboard.writeText(config.gistId);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className="backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="GitHub Sync"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="drawer drawer-narrow sync-drawer">
        <div className="drawer-header">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <Cloud size={16} color="var(--accent)" />
              <span className={`status-badge ${badge.className}`}>
                <span className="status-dot" />
                {badge.label}
              </span>
            </div>
            <h2 style={{ margin: 0, fontSize: 18 }}>GitHub Sync</h2>
          </div>
          <button
            type="button"
            className="btn btn-icon btn-ghost"
            onClick={onClose}
            aria-label="Close GitHub Sync"
          >
            <X size={18} />
          </button>
        </div>

        <div className="drawer-body">
          {error && <div className="alert alert-error">{error}</div>}

          {status === 'conflict' && conflictRemote && (
            <div className="panel sync-conflict-box">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <AlertTriangle size={16} color="var(--status-verify)" />
                <strong style={{ fontSize: 13.5 }}>Both devices changed your list</strong>
              </div>
              <p className="cell-muted" style={{ margin: '0 0 12px', fontSize: 12.5 }}>
                Local: <strong>{localWatchedCount} watched</strong> ·{' '}
                <strong>{localResearchCount} research</strong>
                <br />
                GitHub: <strong>{conflictRemote.watched.length} watched</strong> ·{' '}
                <strong>{conflictRemote.research.length} research</strong>
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <button type="button" className="btn btn-primary btn-sm" onClick={onResolveUseRemote}>
                  Use GitHub Version
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => void onResolveOverwriteRemote()}
                >
                  Keep Local &amp; Overwrite GitHub
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={onDownloadLocalBackup}
                >
                  <Download size={13} />
                  Download Local Backup First
                </button>
              </div>
            </div>
          )}

          {!config ? (
            <form onSubmit={handleCreate}>
              <p className="cell-muted" style={{ marginTop: 0, fontSize: 13, lineHeight: 1.5 }}>
                <strong>Visitors automatically see the latest live list</strong> in read-only mode
                (no token needed). Only the owner can push updates by connecting a GitHub token
                below — stored strictly inside this browser&apos;s{' '}
                <span className="mono">localStorage</span>.
              </p>

              <div className="panel" style={{ padding: 12, fontSize: 12.5 }}>
                <div style={{ fontWeight: 700, marginBottom: 6 }}>Quick setup (once)</div>
                <ol style={{ margin: 0, paddingLeft: 18, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                  <li>
                    <a
                      href="https://github.com/settings/tokens/new?description=Master+Anime+Database+Sync&scopes=gist"
                      target="_blank"
                      rel="noreferrer"
                    >
                      Create a classic token
                    </a>{' '}
                    with <strong>only <code>gist</code></strong> checked.
                  </li>
                  <li>Paste it below and tap <strong>Create Private Gist</strong>.</li>
                  <li>On your phone, paste the same token + Gist ID and tap <strong>Connect Existing</strong>.</li>
                </ol>
              </div>

              <div className="field">
                <label htmlFor="gh-token">GitHub Token (gist scope)</label>
                <input
                  id="gh-token"
                  type="password"
                  className="input mono"
                  placeholder="ghp_…"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  autoComplete="off"
                />
              </div>

              <div className="field">
                <label htmlFor="gh-gist-id">Existing Gist ID (optional)</label>
                <input
                  id="gh-gist-id"
                  type="text"
                  className="input mono"
                  placeholder="Leave blank to create new"
                  value={gistId}
                  onChange={(e) => setGistId(e.target.value)}
                  autoComplete="off"
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {gistId.trim() ? (
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busy || !token.trim()}
                    onClick={() => void handleConnect()}
                  >
                    {busy ? <Loader2 size={14} className="spin" /> : <Cloud size={14} />}
                    Connect Existing Gist
                  </button>
                ) : (
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={busy || !token.trim()}
                  >
                    {busy ? <Loader2 size={14} className="spin" /> : <Cloud size={14} />}
                    Create Private Gist
                  </button>
                )}
              </div>
            </form>
          ) : (
            <div>
              <div className="panel">
                <dl className="meta-kv-grid" style={{ gridTemplateColumns: '1fr' }}>
                  <div>
                    <dt>Last Synced</dt>
                    <dd className="mono" style={{ fontSize: 12.5 }}>
                      {formatSyncTime(config.lastSyncedAt)}
                    </dd>
                  </div>
                  <div>
                    <dt>Private Gist ID (paste on your phone)</dt>
                    <dd style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
                      <code
                        style={{
                          flex: 1,
                          minWidth: 0,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          padding: '5px 8px',
                          borderRadius: 6,
                          background: 'var(--bg-input)',
                          border: '1px solid var(--border)',
                          fontSize: 11.5,
                        }}
                      >
                        {config.gistId}
                      </code>
                      <button
                        type="button"
                        className="btn btn-sm btn-icon"
                        onClick={() => void handleCopyId()}
                        aria-label="Copy Gist ID"
                        title="Copy Gist ID"
                      >
                        {copied ? <Check size={14} color="var(--status-completed)" /> : <Copy size={13} />}
                      </button>
                    </dd>
                  </div>
                </dl>

                {config.gistUrl && (
                  <a
                    href={config.gistUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-sm"
                    style={{ marginTop: 12, textDecoration: 'none', width: '100%' }}
                  >
                    Open Private Gist <ExternalLink size={12} />
                  </a>
                )}
              </div>

              <label className="toggle-row" style={{ marginBottom: 14 }}>
                <input
                  type="checkbox"
                  checked={config.autoSync}
                  onChange={(e) => onToggleAutoSync(e.target.checked)}
                />
                <span>Auto-sync (pull on open, push after edits)</span>
              </label>

              <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ flex: 1 }}
                  disabled={status === 'syncing'}
                  onClick={() => void onPushNow()}
                >
                  {status === 'syncing' ? (
                    <Loader2 size={14} className="spin" />
                  ) : (
                    <Upload size={14} />
                  )}
                  Push Now
                </button>
                <button
                  type="button"
                  className="btn"
                  style={{ flex: 1 }}
                  disabled={status === 'syncing'}
                  onClick={() => void onPullNow()}
                >
                  <RefreshCw size={14} />
                  Pull Now
                </button>
              </div>

              <p className="cell-muted" style={{ fontSize: 12, lineHeight: 1.5, marginTop: 0 }}>
                Syncs <span className="mono">master-anime-database.json</span> (~15 KB) and an
                up-to-date <span className="mono">MASTER_ANIME_DATABASE.md</span> mirror. Poster
                artwork stays bundled locally.
              </p>

              {confirmDisconnect ? (
                <div className="alert alert-error" style={{ marginTop: 12 }}>
                  Remove the GitHub token from this browser? Your private Gist and local anime list
                  will not be deleted.
                  <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                    <button
                      type="button"
                      className="btn btn-sm btn-danger"
                      onClick={() => {
                        onDisconnect();
                        setConfirmDisconnect(false);
                      }}
                    >
                      Disconnect
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => setConfirmDisconnect(false)}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ color: 'var(--danger)', marginTop: 6 }}
                  onClick={() => setConfirmDisconnect(true)}
                >
                  <CloudOff size={13} />
                  Disconnect this device
                </button>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
