import { AlertTriangle, CheckCircle2, Plus, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  RESEARCH_GENRE_META,
  STATUS_META,
  type DatabaseState,
  type ResearchAnime,
  type ResearchGenre,
  type StatusCategory,
} from '../types/anime';
import { findDuplicateMatch } from '../utils/animeRules';

interface AddAnimeModalProps {
  open: boolean;
  state: DatabaseState;
  moveFromResearch?: ResearchAnime | null;
  onClose: () => void;
  onAddWatched: (payload: {
    title: string;
    rating: string | null;
    notes: string;
    seasonsInfo: string;
    status: StatusCategory;
    statusNote: string;
  }) => void;
  onAddResearch: (payload: {
    title: string;
    genreSection: ResearchGenre;
    notes: string;
  }) => void;
  onConfirmMove: (payload: {
    researchId: string;
    status: StatusCategory;
    statusNote: string;
    rating: string | null;
    seasonsInfo: string;
    notes: string;
  }) => void;
}

const STATUS_OPTIONS: StatusCategory[] = [
  'completed',
  'continuation_announced',
  'released_2026',
  'waiting_dormant',
  'needs_verification',
];

export function AddAnimeModal({
  open,
  state,
  moveFromResearch,
  onClose,
  onAddWatched,
  onAddResearch,
  onConfirmMove,
}: AddAnimeModalProps) {
  const [mode, setMode] = useState<'watched' | 'research'>('watched');
  const [title, setTitle] = useState('');
  const [rating, setRating] = useState('');
  const [notes, setNotes] = useState('');
  const [seasonsInfo, setSeasonsInfo] = useState('');
  const [status, setStatus] = useState<StatusCategory>('needs_verification');
  const [statusNote, setStatusNote] = useState('');
  const [genreSection, setGenreSection] = useState<ResearchGenre>('romance_comedy_sol');

  useEffect(() => {
    if (!open) return;
    if (moveFromResearch) {
      setMode('watched');
      setTitle(moveFromResearch.title);
      setNotes(moveFromResearch.notes);
      setRating('');
      setSeasonsInfo('Watched (moved from Research List)');
      setStatus('needs_verification');
      setStatusNote('Verify official adaptation status.');
    } else {
      setMode('watched');
      setTitle('');
      setRating('');
      setNotes('');
      setSeasonsInfo('');
      setStatus('needs_verification');
      setStatusNote('');
      setGenreSection('romance_comedy_sol');
    }
  }, [open, moveFromResearch]);

  const duplicate = useMemo(() => {
    if (!open || moveFromResearch) return null;
    return findDuplicateMatch(title, state);
  }, [open, title, state, moveFromResearch]);

  if (!open) return null;

  const isBlocked =
    !title.trim() ||
    (!moveFromResearch && duplicate?.list === 'watched') ||
    (!moveFromResearch && mode === 'research' && duplicate?.list === 'research');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isBlocked) return;

    if (moveFromResearch) {
      onConfirmMove({
        researchId: moveFromResearch.id,
        status,
        statusNote: statusNote.trim(),
        rating: rating.trim() || null,
        seasonsInfo: seasonsInfo.trim(),
        notes: notes.trim(),
      });
      onClose();
      return;
    }

    if (mode === 'watched') {
      if (duplicate?.list === 'research') {
        onConfirmMove({
          researchId: duplicate.item.id,
          status,
          statusNote: statusNote.trim(),
          rating: rating.trim() || null,
          seasonsInfo: seasonsInfo.trim(),
          notes: notes.trim(),
        });
      } else {
        onAddWatched({
          title: title.trim(),
          rating: rating.trim() || null,
          notes: notes.trim(),
          seasonsInfo: seasonsInfo.trim(),
          status,
          statusNote: statusNote.trim(),
        });
      }
    } else {
      onAddResearch({
        title: title.trim(),
        genreSection,
        notes: notes.trim(),
      });
    }
    onClose();
  };

  return (
    <div
      className="backdrop backdrop-center"
      role="dialog"
      aria-modal="true"
      aria-label={moveFromResearch ? 'Move Research to Watched' : 'Add Anime'}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form className="modal" onSubmit={handleSubmit}>
        <div className="modal-header">
          <div>
            <h2 style={{ margin: 0, fontSize: 18 }}>
              {moveFromResearch ? 'Mark as Watched' : 'Add Anime to Database'}
            </h2>
            <p className="cell-muted" style={{ margin: '2px 0 0' }}>
              {moveFromResearch
                ? 'Moves title from Part 3 → Part 1 & Part 2 automatically.'
                : 'Duplicate & alias detection runs live across all lists.'}
            </p>
          </div>
          <button
            type="button"
            className="btn btn-icon btn-ghost"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {!moveFromResearch && (
            <div className="segmented" style={{ marginBottom: 16, width: '100%' }}>
              <button
                type="button"
                className={mode === 'watched' ? 'active' : ''}
                style={{ flex: 1, height: 32 }}
                onClick={() => setMode('watched')}
              >
                Part 1 &amp; 2 · Watched
              </button>
              <button
                type="button"
                className={mode === 'research' ? 'active' : ''}
                style={{ flex: 1, height: 32 }}
                onClick={() => setMode('research')}
              >
                Part 3 · Research
              </button>
            </div>
          )}

          <div className="field">
            <label htmlFor="add-title">Official English Title</label>
            <input
              id="add-title"
              className="input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={Boolean(moveFromResearch)}
              placeholder="e.g. Vinland Saga"
              autoFocus
            />
          </div>

          {duplicate && (
            <div
              className={`alert ${
                duplicate.list === 'watched' || mode === 'research' ? 'alert-error' : 'alert-warn'
              }`}
              style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}
            >
              <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                {duplicate.list === 'watched' ? (
                  <>
                    Already in <strong>Part 1 (Watched)</strong> as{' '}
                    <strong>{duplicate.item.title}</strong>
                    {duplicate.matchedOn !== duplicate.item.title && (
                      <> (matched alias: "{duplicate.matchedOn}")</>
                    )}
                    . Duplicate blocked.
                  </>
                ) : mode === 'research' ? (
                  <>
                    Already in <strong>Part 3 (Research)</strong> as{' '}
                    <strong>{duplicate.item.title}</strong>. Duplicate blocked.
                  </>
                ) : (
                  <>
                    Found in <strong>Part 3 (Research)</strong>! Submitting will remove it from
                    Research and move it to Watched automatically.
                  </>
                )}
              </div>
            </div>
          )}

          {mode === 'watched' ? (
            <>
              <div className="form-grid-2">
                <div className="field">
                  <label htmlFor="add-rating">Personal Rating (Optional)</label>
                  <input
                    id="add-rating"
                    className="input mono"
                    value={rating}
                    onChange={(e) => setRating(e.target.value)}
                    placeholder="Leave blank if unrated"
                  />
                </div>
                <div className="field">
                  <label htmlFor="add-seasons">Seasons / Format</label>
                  <input
                    id="add-seasons"
                    className="input"
                    value={seasonsInfo}
                    onChange={(e) => setSeasonsInfo(e.target.value)}
                    placeholder="e.g. S1–S2"
                  />
                </div>
              </div>

              <div className="field">
                <label htmlFor="add-status">Part 2 Status Category</label>
                <select
                  id="add-status"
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

              <div className="field">
                <label htmlFor="add-status-note">Status Note</label>
                <input
                  id="add-status-note"
                  className="input"
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                  placeholder="Optional reason or release status…"
                />
              </div>
            </>
          ) : (
            <div className="field">
              <label htmlFor="add-genre">Genre Section</label>
              <select
                id="add-genre"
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
          )}

          <div className="field" style={{ marginBottom: 0 }}>
            <label htmlFor="add-notes">Personal / Research Notes</label>
            <textarea
              id="add-notes"
              className="textarea"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Opinions, dub info, reminders…"
            />
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={isBlocked}>
            {moveFromResearch || duplicate?.list === 'research' ? (
              <>
                <CheckCircle2 size={15} />
                Move to Watched
              </>
            ) : (
              <>
                <Plus size={15} />
                Add Entry
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
