import {
  AlertTriangle,
  ArrowDownUp,
  CheckCircle2,
  FileJson,
  FileText,
  RotateCcw,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { STATUS_META, type DatabaseState, type StatusCategory } from '../types/anime';
import { runDatabaseAudit } from '../utils/animeRules';

interface AuditViewProps {
  state: DatabaseState;
  onSortAll: () => void;
  onExportMarkdown: () => void;
  onExportJson: () => void;
  onImportJson: (raw: string) => void;
  onClearCache: () => void;
  onResetSeed: () => void;
  onOpenById: (list: 'watched' | 'research', id: string) => void;
  readOnly: boolean;
}

function formatFromLabel(from: StatusCategory | 'research' | 'new'): string {
  if (from === 'research') return 'Part 3 (Research)';
  if (from === 'new') return 'New Entry';
  return STATUS_META[from].shortLabel;
}

export function AuditView({
  state,
  onSortAll,
  onExportMarkdown,
  onExportJson,
  onImportJson,
  onClearCache,
  onResetSeed,
  onOpenById,
  readOnly,
}: AuditViewProps) {
  const report = useMemo(() => runDatabaseAudit(state), [state]);
  const fileRef = useRef<HTMLInputElement>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    try {
      const text = await file.text();
      onImportJson(text);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to import JSON file.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <section>
      <div className="section-header">
        <div>
          <h2 className="section-title">Audit, Reconciliation &amp; Backup</h2>
          <p className="section-subtitle">
            Live integrity checks across Parts 1–3, historical status movement log, and lossless
            Markdown / JSON import &amp; export.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {!readOnly && (
            <button type="button" className="btn" onClick={onSortAll}>
              <ArrowDownUp size={15} />
              Sort All A–Z
            </button>
          )}
          <button type="button" className="btn btn-primary" onClick={onExportMarkdown}>
            <FileText size={15} />
            Export Markdown
          </button>
        </div>
      </div>

      {/* Summary metrics */}
      <div className="stats-grid">
        <div className="stat-card">
          <span className="stat-label">Part 1 · Unique Watched</span>
          <span className="stat-value">{report.watchedCount}</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Part 3 · Research List</span>
          <span className="stat-value">{report.researchCount}</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Rated Watched Titles</span>
          <span className="stat-value">{report.ratedCount}</span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Average Personal Rating</span>
          <span className="stat-value" style={{ color: 'var(--rating-gold)' }}>
            {report.averageRating !== null ? report.averageRating.toFixed(2) : '—'}
          </span>
        </div>
        <div className="stat-card">
          <span className="stat-label">Cached Posters</span>
          <span className="stat-value">{Object.keys(state.metadataCache).length}</span>
        </div>
      </div>

      {/* Health Checks */}
      <div className="category-section">
        <div className="category-head">
          <h3>Database Integrity Checks</h3>
        </div>
        <div className="audit-checks-grid">
          {report.checks.map((chk) => (
            <div key={chk.id} className="audit-check-card">
              <div className="audit-check-icon">
                {chk.severity === 'ok' && (
                  <CheckCircle2 size={18} color="var(--status-completed)" />
                )}
                {chk.severity === 'warn' && (
                  <AlertTriangle size={18} color="var(--status-2026)" />
                )}
                {chk.severity === 'error' && <XCircle size={18} color="var(--danger)" />}
              </div>
              <div>
                <div style={{ fontWeight: 700, fontSize: 13.5 }}>{chk.label}</div>
                <div className="cell-muted" style={{ marginTop: 2 }}>
                  {chk.detail}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Pending Verification Items */}
      {report.verificationItems.length > 0 && (
        <div className="category-section">
          <div className="category-head">
            <h3>Flagged Verification Items ({report.verificationItems.length})</h3>
          </div>
          <div className="table-card">
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>List</th>
                    <th>Title</th>
                    <th>Reason / Action</th>
                  </tr>
                </thead>
                <tbody>
                  {report.verificationItems.map((item, idx) => (
                    <tr
                      key={`${item.id}-${idx}`}
                      className="row-clickable"
                      onClick={() => onOpenById(item.list, item.id)}
                    >
                      <td>
                        <span className="chip">
                          {item.list === 'watched' ? 'Part 1/2' : 'Part 3'}
                        </span>
                      </td>
                      <td className="cell-title">{item.title}</td>
                      <td className="cell-muted">{item.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Movement Log */}
      <div className="category-section">
        <div className="category-head">
          <h3>Status Movement &amp; Addition Log ({state.movements.length})</h3>
        </div>
        <div className="table-card">
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th style={{ width: 112 }}>Date</th>
                  <th>Anime Title</th>
                  <th>From</th>
                  <th>To</th>
                  <th>Reason</th>
                </tr>
              </thead>
              <tbody>
                {state.movements.map((m) => (
                  <tr key={m.id}>
                    <td className="mono cell-muted">{m.date}</td>
                    <td className="cell-title">{m.title}</td>
                    <td className="cell-muted">{formatFromLabel(m.from)}</td>
                    <td>
                      <span className={`status-badge status-${m.to}`}>
                        <span className="status-dot" />
                        {STATUS_META[m.to].shortLabel}
                      </span>
                    </td>
                    <td className="cell-muted">{m.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Reconciliation History */}
      <div className="category-section">
        <div className="category-head">
          <h3>Inventory Reconciliation History</h3>
        </div>
        <div className="table-card">
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th style={{ width: 112 }}>Date</th>
                  <th style={{ width: 130 }}>Type</th>
                  <th>Summary</th>
                </tr>
              </thead>
              <tbody>
                {state.reconciliationLog.map((r) => (
                  <tr key={r.id}>
                    <td className="mono cell-muted">{r.date}</td>
                    <td>
                      <span className="chip">{r.type.replace('_', ' ')}</span>
                    </td>
                    <td>{r.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Data Management */}
      <div className="panel">
        <h3 className="panel-title">Data Backup &amp; Storage Management</h3>
        <p className="cell-muted" style={{ marginTop: 0 }}>
          All changes are saved automatically in browser <span className="mono">localStorage</span>.
          Use Export Markdown to update your disk copy of{' '}
          <span className="mono">MASTER_ANIME_DATABASE.md</span> or Export JSON for a full backup
          (including cached poster URLs).
        </p>

        {importError && <div className="alert alert-error">{importError}</div>}

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <button type="button" className="btn" onClick={onExportMarkdown}>
            <FileText size={15} />
            Export MASTER_ANIME_DATABASE.md
          </button>
          <button type="button" className="btn" onClick={onExportJson}>
            <FileJson size={15} />
            Export JSON Backup
          </button>
          {!readOnly && (
            <>
              <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
                <Upload size={15} />
                Import JSON Backup
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFile}
                style={{ display: 'none' }}
              />
              <button type="button" className="btn" onClick={onClearCache}>
                <Trash2 size={15} />
                Clear Poster Cache
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => setConfirmReset((v) => !v)}
              >
                <RotateCcw size={15} />
                Reset to Seed
              </button>
            </>
          )}
        </div>

        {!readOnly && confirmReset && (
          <div className="alert alert-error" style={{ marginTop: 14, marginBottom: 0 }}>
            Reset all lists, ratings, notes, and logs back to the initial 20 Dec 2026 seed?
            (Export a backup first if you want to keep recent edits.)
            <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
              <button
                type="button"
                className="btn btn-sm btn-danger"
                onClick={() => {
                  onResetSeed();
                  setConfirmReset(false);
                }}
              >
                Confirm Reset
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setConfirmReset(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
