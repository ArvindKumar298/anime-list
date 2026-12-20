import {
  CheckCircle2,
  ExternalLink,
  Loader2,
  RefreshCw,
  Save,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { fetchFullMetadata } from '../services/animeApi';
import {
  RESEARCH_GENRE_META,
  STATUS_META,
  type ExternalMetadata,
  type ResearchAnime,
  type ResearchGenre,
  type StatusCategory,
  type WatchedAnime,
} from '../types/anime';
import { getPosterGradient, getTitleMonogram } from '../utils/animeRules';

interface AnimeDrawerProps {
  target:
    | { list: 'watched'; item: WatchedAnime }
    | { list: 'research'; item: ResearchAnime }
    | null;
  metadata?: ExternalMetadata;
  onClose: () => void;
  onSaveWatched: (
    id: string,
    patch: Partial<Omit<WatchedAnime, 'id' | 'addedAt'>>,
    statusChange?: { to: StatusCategory; reason: string }
  ) => void;
  onDeleteWatched: (id: string) => void;
  onSaveResearch: (id: string, patch: Partial<Omit<ResearchAnime, 'id' | 'addedAt'>>) => void;
  onDeleteResearch: (id: string) => void;
  onMoveResearchToWatched: (item: ResearchAnime) => void;
  onCacheMetadata: (title: string, meta: ExternalMetadata) => void;
  onToast: (msg: string) => void;
  readOnly: boolean;
}

const STATUS_OPTIONS: StatusCategory[] = [
  'completed',
  'continuation_announced',
  'released_2026',
  'waiting_dormant',
  'needs_verification',
];

export function AnimeDrawer({
  target,
  metadata,
  onClose,
  onSaveWatched,
  onDeleteWatched,
  onSaveResearch,
  onDeleteResearch,
  onMoveResearchToWatched,
  onCacheMetadata,
  onToast,
  readOnly,
}: AnimeDrawerProps) {
  const [title, setTitle] = useState('');
  const [rating, setRating] = useState('');
  const [notes, setNotes] = useState('');
  const [seasonsInfo, setSeasonsInfo] = useState('');
  const [status, setStatus] = useState<StatusCategory>('waiting_dormant');
  const [statusNote, setStatusNote] = useState('');
  const [moveReason, setMoveReason] = useState('');
  const [contTitle, setContTitle] = useState('');
  const [contAnnounced, setContAnnounced] = useState('');
  const [contRelease, setContRelease] = useState('');
  const [contProd, setContProd] = useState('Announced');

  const [genreSection, setGenreSection] = useState<ResearchGenre>('romance_comedy_sol');
  const [needsVerify, setNeedsVerify] = useState(false);

  const [fetching, setFetching] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setConfirmDelete(false);
    setFetchError(null);
    setMoveReason('');
    if (!target) return;
    if (target.list === 'watched') {
      const w = target.item;
      setTitle(w.title);
      setRating(w.rating ?? '');
      setNotes(w.notes);
      setSeasonsInfo(w.seasonsInfo);
      setStatus(w.status);
      setStatusNote(w.statusNote);
      setContTitle(w.continuation?.announcedContinuation ?? '');
      setContAnnounced(w.continuation?.announcementDate ?? 'Needs verification');
      setContRelease(w.continuation?.expectedReleaseDate ?? 'TBA');
      setContProd(w.continuation?.productionStatus ?? 'Announced');
    } else {
      const r = target.item;
      setTitle(r.title);
      setGenreSection(r.genreSection);
      setNotes(r.notes);
      setNeedsVerify(Boolean(r.needsTitleVerification));
    }
  }, [target]);

  if (!target) return null;

  const isWatched = target.list === 'watched';
  const originalStatus = isWatched ? target.item.status : null;
  const statusChanged = isWatched && status !== originalStatus;

  const handleFetch = async () => {
    setFetching(true);
    setFetchError(null);
    try {
      const meta = await fetchFullMetadata(target.item.title, { includeJikan: true });
      onCacheMetadata(target.item.title, meta);
      onToast(`Fetched live metadata for ${target.item.title}`);
    } catch (err) {
      setFetchError(err instanceof Error ? err.message : 'Unable to fetch metadata right now.');
    } finally {
      setFetching(false);
    }
  };

  const handleSave = () => {
    if (!title.trim()) return;
    if (isWatched) {
      const patch: Partial<Omit<WatchedAnime, 'id' | 'addedAt'>> = {
        title: title.trim(),
        rating: rating.trim() || null,
        notes: notes.trim(),
        seasonsInfo: seasonsInfo.trim(),
        statusNote: statusNote.trim(),
        continuation:
          status === 'continuation_announced'
            ? {
                announcedContinuation: contTitle.trim() || statusNote.trim() || 'TBA',
                announcementDate: contAnnounced.trim() || 'Needs verification',
                expectedReleaseDate: contRelease.trim() || 'TBA',
                productionStatus: contProd.trim() || 'Announced',
              }
            : undefined,
      };
      onSaveWatched(
        target.item.id,
        patch,
        statusChanged
          ? { to: status, reason: moveReason.trim() || statusNote.trim() || 'Status updated.' }
          : undefined
      );
      onToast(`Saved changes to ${title.trim()}`);
      onClose();
    } else {
      onSaveResearch(target.item.id, {
        title: title.trim(),
        genreSection,
        notes: notes.trim(),
        needsTitleVerification: needsVerify,
      });
      onToast(`Updated research entry ${title.trim()}`);
      onClose();
    }
  };

  return (
    <div
      className="backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Details for ${target.item.title}`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="drawer">
        <div className="drawer-header">
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <span className="chip">{isWatched ? 'Part 1 · Watched' : 'Part 3 · Research'}</span>
              {isWatched && (
                <span className={`status-badge status-${target.item.status}`}>
                  <span className="status-dot" />
                  {STATUS_META[target.item.status].shortLabel}
                </span>
              )}
            </div>
            <h2 style={{ margin: 0, fontSize: 19, letterSpacing: '-0.02em' }}>
              {target.item.title}
            </h2>
          </div>
          <button
            type="button"
            className="btn btn-icon btn-ghost"
            onClick={onClose}
            aria-label="Close drawer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="drawer-body">
          {/* Hero */}
          <div className={`drawer-hero ${metadata?.bannerImage ? 'has-wallpaper' : ''}`}>
            {metadata?.bannerImage && (
              <>
                <img
                  className="drawer-hero-bg"
                  src={metadata.bannerImage}
                  alt=""
                  aria-hidden="true"
                />
                <div className="drawer-hero-scrim" aria-hidden="true" />
              </>
            )}
            <div
              className="drawer-poster"
              style={
                metadata?.coverImage
                  ? undefined
                  : { background: getPosterGradient(target.item.title) }
              }
            >
              {metadata?.coverImage ? (
                <img src={metadata.coverImage} alt={`${target.item.title} poster`} />
              ) : (
                <div className="poster-fallback" style={{ padding: 10 }}>
                  <span className="poster-monogram" style={{ fontSize: 28, marginBottom: 0 }}>
                    {getTitleMonogram(target.item.title)}
                  </span>
                </div>
              )}
            </div>

            <div className="drawer-hero-info">
              {metadata?.nativeTitle && (
                <div className="cell-muted" style={{ fontSize: 12.5 }}>
                  {metadata.nativeTitle}
                </div>
              )}
              <div className="chip-row">
                {isWatched && target.item.rating && (
                  <span className="rating-badge">
                    <Star size={11} fill="currentColor" />
                    Personal: {target.item.rating}
                  </span>
                )}
                {metadata?.malScore != null && (
                  <span className="chip mono">MAL {metadata.malScore.toFixed(2)}</span>
                )}
                {metadata?.anilistScore != null && (
                  <span className="chip mono">AniList {metadata.anilistScore}%</span>
                )}
              </div>

              <div style={{ marginTop: 'auto', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {!readOnly && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={handleFetch}
                    disabled={fetching}
                  >
                    {fetching ? <Loader2 size={13} className="spin" /> : <RefreshCw size={13} />}
                    {metadata ? 'Refresh Live Info' : 'Fetch Art & Metadata'}
                  </button>
                )}
                {metadata?.anilistId && (
                  <a
                    className="btn btn-sm"
                    href={`https://anilist.co/anime/${metadata.anilistId}`}
                    target="_blank"
                    rel="noreferrer"
                    style={{ textDecoration: 'none' }}
                  >
                    AniList <ExternalLink size={12} />
                  </a>
                )}
                {metadata?.malId && (
                  <a
                    className="btn btn-sm"
                    href={`https://myanimelist.net/anime/${metadata.malId}`}
                    target="_blank"
                    rel="noreferrer"
                    style={{ textDecoration: 'none' }}
                  >
                    MAL <ExternalLink size={12} />
                  </a>
                )}
              </div>
            </div>
          </div>

          {fetchError && <div className="alert alert-error">{fetchError}</div>}

          {/* Personal Record (Read-Only for Visitors / Editor for Owner) */}
          <div className="panel">
            <h3 className="panel-title">
              <span>{readOnly ? 'Personal Notes & Status' : 'Personal Record'}</span>
              <span className="cell-muted" style={{ fontWeight: 500, textTransform: 'none' }}>
                {readOnly ? 'Read-only view' : 'Never overwritten by API'}
              </span>
            </h3>

            {readOnly ? (
              <dl className="meta-kv-grid">
                {isWatched ? (
                  <>
                    <div>
                      <dt>Personal Rating</dt>
                      <dd>{target.item.rating || 'Not rated'}</dd>
                    </div>
                    <div>
                      <dt>Seasons / Format</dt>
                      <dd>{target.item.seasonsInfo || '—'}</dd>
                    </div>
                    <div style={{ gridColumn: '1 / -1' }}>
                      <dt>Part 2 Status</dt>
                      <dd>
                        <span className={`status-badge status-${target.item.status}`}>
                          <span className="status-dot" />
                          {STATUS_META[target.item.status].label}
                        </span>
                        {target.item.statusNote && (
                          <div className="cell-muted" style={{ marginTop: 6 }}>
                            {target.item.statusNote}
                          </div>
                        )}
                      </dd>
                    </div>
                    {target.item.continuation && (
                      <div style={{ gridColumn: '1 / -1' }}>
                        <dt>Upcoming Continuation</dt>
                        <dd>
                          {target.item.continuation.announcedContinuation}
                          <div className="cell-muted" style={{ marginTop: 2 }}>
                            Expected: {target.item.continuation.expectedReleaseDate} ·{' '}
                            {target.item.continuation.productionStatus}
                          </div>
                        </dd>
                      </div>
                    )}
                    {target.item.notes && (
                      <div style={{ gridColumn: '1 / -1' }}>
                        <dt>Personal Notes</dt>
                        <dd>{target.item.notes}</dd>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <div>
                      <dt>Genre Section</dt>
                      <dd>{RESEARCH_GENRE_META[target.item.genreSection].label}</dd>
                    </div>
                    <div>
                      <dt>List</dt>
                      <dd>Research List (Part 3)</dd>
                    </div>
                    {target.item.notes && (
                      <div style={{ gridColumn: '1 / -1' }}>
                        <dt>Notes</dt>
                        <dd>{target.item.notes}</dd>
                      </div>
                    )}
                  </>
                )}
              </dl>
            ) : (
              <>
                <div className="field">
                  <label htmlFor="drawer-title">Official English Title</label>
                  <input
                    id="drawer-title"
                    className="input"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </div>

            {isWatched ? (
              <>
                <div className="form-grid-2">
                  <div className="field">
                    <label htmlFor="drawer-rating">Personal Rating (Exact Format)</label>
                    <input
                      id="drawer-rating"
                      className="input mono"
                      placeholder="e.g. 9.60 or 9/10"
                      value={rating}
                      onChange={(e) => setRating(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="drawer-seasons">Seasons / Format Watched</label>
                    <input
                      id="drawer-seasons"
                      className="input"
                      placeholder="e.g. S1–S2, Movie"
                      value={seasonsInfo}
                      onChange={(e) => setSeasonsInfo(e.target.value)}
                    />
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="drawer-notes">Personal Notes & Opinion</label>
                  <textarea
                    id="drawer-notes"
                    className="textarea"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Preserve personal notes…"
                  />
                </div>

                <div className="field">
                  <label htmlFor="drawer-status">Part 2 Status Classification</label>
                  <select
                    id="drawer-status"
                    className="select"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as StatusCategory)}
                  >
                    {STATUS_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {STATUS_META[opt].label}
                      </option>
                    ))}
                  </select>
                </div>

                {statusChanged && (
                  <div className="alert alert-warn">
                    Moving from <strong>{STATUS_META[originalStatus!].shortLabel}</strong> to{' '}
                    <strong>{STATUS_META[status].shortLabel}</strong> will be logged in Audit &amp;
                    History. Part 1 stays untouched.
                    <div className="field" style={{ marginTop: 8, marginBottom: 0 }}>
                      <label htmlFor="drawer-move-reason" style={{ color: 'inherit' }}>
                        Reason for movement
                      </label>
                      <input
                        id="drawer-move-reason"
                        className="input"
                        value={moveReason}
                        onChange={(e) => setMoveReason(e.target.value)}
                        placeholder="Official announcement / release details…"
                      />
                    </div>
                  </div>
                )}

                <div className="field">
                  <label htmlFor="drawer-status-note">Status Note</label>
                  <textarea
                    id="drawer-status-note"
                    className="textarea"
                    style={{ minHeight: 58 }}
                    value={statusNote}
                    onChange={(e) => setStatusNote(e.target.value)}
                  />
                </div>

                {status === 'continuation_announced' && (
                  <div
                    style={{
                      padding: 12,
                      borderRadius: 'var(--radius-sm)',
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    <div
                      style={{
                        fontSize: 11.5,
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                        color: 'var(--status-announced)',
                        marginBottom: 10,
                      }}
                    >
                      Continuation Details (Category 2)
                    </div>
                    <div className="field">
                      <label htmlFor="cont-title">Announced Continuation</label>
                      <input
                        id="cont-title"
                        className="input"
                        value={contTitle}
                        onChange={(e) => setContTitle(e.target.value)}
                      />
                    </div>
                    <div className="form-grid-2">
                      <div className="field">
                        <label htmlFor="cont-date">Announcement Date</label>
                        <input
                          id="cont-date"
                          className="input"
                          value={contAnnounced}
                          onChange={(e) => setContAnnounced(e.target.value)}
                        />
                      </div>
                      <div className="field">
                        <label htmlFor="cont-rel">Expected Release</label>
                        <input
                          id="cont-rel"
                          className="input"
                          value={contRelease}
                          onChange={(e) => setContRelease(e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="field" style={{ marginBottom: 0 }}>
                      <label htmlFor="cont-prod">Production Status</label>
                      <input
                        id="cont-prod"
                        className="input"
                        value={contProd}
                        onChange={(e) => setContProd(e.target.value)}
                      />
                    </div>
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="field">
                  <label htmlFor="drawer-genre">Genre Section (Part 3)</label>
                  <select
                    id="drawer-genre"
                    className="select"
                    value={genreSection}
                    onChange={(e) => setGenreSection(e.target.value as ResearchGenre)}
                  >
                    {(Object.keys(RESEARCH_GENRE_META) as ResearchGenre[]).map((g) => (
                      <option key={g} value={g}>
                        {RESEARCH_GENRE_META[g].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="drawer-r-notes">Research Notes (dub info, genres, ratings)</label>
                  <textarea
                    id="drawer-r-notes"
                    className="textarea"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </div>
                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    fontSize: 13,
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={needsVerify}
                    onChange={(e) => setNeedsVerify(e.target.checked)}
                  />
                  <span>Flag official title as Needs Verification</span>
                </label>

                <div style={{ marginTop: 14 }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => onMoveResearchToWatched(target.item)}
                  >
                    <CheckCircle2 size={15} />
                    I Finished Watching — Move to Part 1 &amp; 2
                  </button>
                </div>
              </>
            )}
              </>
            )}
          </div>

          {/* Section 1 External Overview */}
          <div className="panel">
            <h3 className="panel-title">
              <span>1. Basic Information (External Reference)</span>
              {metadata?.checkedAt && (
                <span className="mono" style={{ fontSize: 11, fontWeight: 500 }}>
                  Checked {metadata.checkedAt}
                </span>
              )}
            </h3>

            {!metadata ? (
              <p className="cell-muted" style={{ margin: 0 }}>
                Click <strong>Fetch Art &amp; Metadata</strong> above to load live poster art,
                studios, genres, episode count, external AniList/MAL scores, and spoiler-free
                synopsis. Works offline gracefully.
              </p>
            ) : (
              <>
                <dl className="meta-kv-grid">
                  <div>
                    <dt>Alternative Titles</dt>
                    <dd>{[metadata.englishTitle, metadata.romajiTitle].filter(Boolean).join(' · ') || 'Unavailable'}</dd>
                  </div>
                  <div>
                    <dt>Release Year / Status</dt>
                    <dd>{[metadata.seasonYear, metadata.status].filter(Boolean).join(' · ') || 'Unavailable'}</dd>
                  </div>
                  <div>
                    <dt>Format / Episodes</dt>
                    <dd>
                      {metadata.format || '—'} · {metadata.episodes ?? 'Unknown'} ep(s)
                    </dd>
                  </div>
                  <div>
                    <dt>Studio</dt>
                    <dd>{metadata.studios?.join(', ') || 'Unavailable'}</dd>
                  </div>
                  <div>
                    <dt>Original Source</dt>
                    <dd>{metadata.source || 'Unavailable'}</dd>
                  </div>
                  <div>
                    <dt>Genres</dt>
                    <dd>{metadata.genres?.join(', ') || 'Unavailable'}</dd>
                  </div>
                </dl>

                <div className="dub-callout">
                  <strong>English Dub Availability:</strong> Not reliably exposed by the free
                  public AniList/Jikan endpoints — verify manually on Crunchyroll, Netflix, Hulu, or
                  HIDIVE rather than assuming.
                </div>

                {metadata.description && (
                  <div style={{ marginTop: 14 }}>
                    <div
                      style={{
                        fontSize: 11.5,
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                        color: 'var(--text-muted)',
                        marginBottom: 6,
                      }}
                    >
                      Synopsis (External · AniList)
                    </div>
                    <p
                      style={{
                        margin: 0,
                        fontSize: 13,
                        color: 'var(--text-secondary)',
                        whiteSpace: 'pre-line',
                        lineHeight: 1.55,
                      }}
                    >
                      {metadata.description}
                    </p>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Delete guard */}
          {!readOnly && confirmDelete && (
            <div className="alert alert-error">
              Permanently remove <strong>{target.item.title}</strong> from{' '}
              <strong>{isWatched ? 'Part 1 (Master Watched List)' : 'Part 3 (Research List)'}</strong>?
              <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  onClick={() => {
                    if (isWatched) onDeleteWatched(target.item.id);
                    else onDeleteResearch(target.item.id);
                    onToast(`Removed ${target.item.title}`);
                    onClose();
                  }}
                >
                  Confirm Delete
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setConfirmDelete(false)}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="drawer-footer">
          {readOnly ? (
            <>
              <span className="cell-muted" style={{ fontSize: 12.5 }}>
                Read-only public view
              </span>
              <button type="button" className="btn" onClick={onClose}>
                Close
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 size={14} />
                Remove
              </button>

              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="btn" onClick={onClose}>
                  Cancel
                </button>
                <button type="button" className="btn btn-primary" onClick={handleSave}>
                  <Save size={14} />
                  Save Changes
                </button>
              </div>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
