import {
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  List,
  SlidersHorizontal,
  Star,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  STATUS_META,
  type ExternalMetadata,
  type StatusCategory,
  type WatchedAnime,
} from '../types/anime';
import {
  compareTitlesAZ,
  getPosterGradient,
  getTitleMonogram,
  normalizeKey,
  parseRatingNumeric,
} from '../utils/animeRules';
import { PosterCard } from './PosterCard';

type SortMode = 'az' | 'recent' | 'rating_desc' | 'rating_asc';

interface WatchedViewProps {
  watched: WatchedAnime[];
  search: string;
  getMetadata: (title: string) => ExternalMetadata | undefined;
  onOpenAnime: (anime: WatchedAnime) => void;
  onQuickRatingChange: (id: string, rating: string) => void;
  readOnly: boolean;
}

const STATUS_ORDER: StatusCategory[] = [
  'completed',
  'continuation_announced',
  'released_2026',
  'waiting_dormant',
  'needs_verification',
];

export function WatchedView({
  watched,
  search,
  getMetadata,
  onOpenAnime,
  onQuickRatingChange,
  readOnly,
}: WatchedViewProps) {
  const [statusFilter, setStatusFilter] = useState<StatusCategory | 'all'>('all');
  const [ratedOnly, setRatedOnly] = useState(false);
  const [notesOnly, setNotesOnly] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>('az');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const [spotlightIdx, setSpotlightIdx] = useState(0);

  const activeFilterCount =
    (statusFilter !== 'all' ? 1 : 0) + (ratedOnly ? 1 : 0) + (notesOnly ? 1 : 0);

  const spotlightItems = useMemo(() => {
    return watched
      .filter((w) => Boolean(getMetadata(w.title)?.bannerImage))
      .sort((a, b) => (parseRatingNumeric(b.rating) ?? -1) - (parseRatingNumeric(a.rating) ?? -1))
      .slice(0, 8);
  }, [watched, getMetadata]);

  useEffect(() => {
    if (spotlightItems.length <= 1) return;
    const t = setInterval(() => {
      setSpotlightIdx((i) => (i + 1) % spotlightItems.length);
    }, 9000);
    return () => clearInterval(t);
  }, [spotlightItems.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFilterDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const activeSpotlight = spotlightItems[spotlightIdx % Math.max(1, spotlightItems.length)];
  const activeSpotlightMeta = activeSpotlight ? getMetadata(activeSpotlight.title) : undefined;

  const filtered = useMemo(() => {
    const q = normalizeKey(search);
    const items = watched.filter((w) => {
      if (statusFilter !== 'all' && w.status !== statusFilter) return false;
      if (ratedOnly && !w.rating) return false;
      if (notesOnly && !w.notes.trim()) return false;
      if (!q) return true;
      return (
        normalizeKey(w.title).includes(q) ||
        w.aliases.some((a) => normalizeKey(a).includes(q)) ||
        normalizeKey(w.notes).includes(q) ||
        normalizeKey(w.statusNote).includes(q)
      );
    });

    return [...items].sort((a, b) => {
      if (sortMode === 'az') return compareTitlesAZ(a.title, b.title);
      if (sortMode === 'recent') {
        const ta = Date.parse(a.addedAt || '') || 0;
        const tb = Date.parse(b.addedAt || '') || 0;
        return tb - ta || compareTitlesAZ(a.title, b.title);
      }
      const ra = parseRatingNumeric(a.rating);
      const rb = parseRatingNumeric(b.rating);
      if (ra === null && rb === null) return compareTitlesAZ(a.title, b.title);
      if (ra === null) return 1;
      if (rb === null) return -1;
      return sortMode === 'rating_desc'
        ? rb - ra || compareTitlesAZ(a.title, b.title)
        : ra - rb || compareTitlesAZ(a.title, b.title);
    });
  }, [watched, search, statusFilter, ratedOnly, notesOnly, sortMode]);

  const clearFilters = () => {
    setStatusFilter('all');
    setRatedOnly(false);
    setNotesOnly(false);
  };

  return (
    <section>
      {!search.trim() &&
        activeFilterCount === 0 &&
        activeSpotlight &&
        activeSpotlightMeta?.bannerImage && (
          <div className="wallpaper-hero" role="region" aria-label="Featured anime wallpaper">
            <img
              className="wallpaper-hero-bg"
              src={activeSpotlightMeta.bannerImage}
              alt=""
              aria-hidden="true"
            />
            <div className="wallpaper-hero-scrim" aria-hidden="true" />
            <div className="wallpaper-hero-inner">
              <div className="wallpaper-hero-poster">
                {activeSpotlightMeta.coverImage ? (
                  <img
                    src={activeSpotlightMeta.coverImage}
                    alt={`${activeSpotlight.title} poster`}
                  />
                ) : (
                  <div
                    className="poster-fallback"
                    style={{ background: getPosterGradient(activeSpotlight.title) }}
                  >
                    <span className="poster-monogram" style={{ fontSize: 28, marginBottom: 0 }}>
                      {getTitleMonogram(activeSpotlight.title)}
                    </span>
                  </div>
                )}
              </div>
              <div className="wallpaper-hero-copy">
                <div className="chip-row" style={{ marginBottom: 6 }}>
                  {activeSpotlight.rating && (
                    <span className="poster-rating-chip">
                      <Star size={11} fill="currentColor" />
                      {activeSpotlight.rating}
                    </span>
                  )}
                  <span className={`status-badge status-${activeSpotlight.status}`}>
                    <span className="status-dot" />
                    {STATUS_META[activeSpotlight.status].shortLabel}
                  </span>
                </div>
                <h2 className="wallpaper-hero-title">{activeSpotlight.title}</h2>
                <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 12 }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => onOpenAnime(activeSpotlight)}
                  >
                    Details
                  </button>
                  {spotlightItems.length > 1 && (
                    <div className="wallpaper-nav">
                      <button
                        type="button"
                        className="wallpaper-nav-btn"
                        aria-label="Previous wallpaper"
                        onClick={() =>
                          setSpotlightIdx(
                            (i) => (i - 1 + spotlightItems.length) % spotlightItems.length
                          )
                        }
                      >
                        <ChevronLeft size={15} />
                      </button>
                      <button
                        type="button"
                        className="wallpaper-nav-btn"
                        aria-label="Next wallpaper"
                        onClick={() => setSpotlightIdx((i) => (i + 1) % spotlightItems.length)}
                      >
                        <ChevronRight size={15} />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

      {/* Minimal single-row bar */}
      <div className="minimal-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn btn-sm ${activeFilterCount > 0 ? 'btn-filter-active' : ''}`}
            onClick={() => setFilterDrawerOpen(true)}
          >
            <SlidersHorizontal size={13} />
            <span>Filters</span>
            {activeFilterCount > 0 && (
              <span className="filter-badge-dot">{activeFilterCount}</span>
            )}
          </button>

          {activeFilterCount > 0 && (
            <button type="button" className="btn btn-sm btn-ghost" onClick={clearFilters}>
              Clear ({filtered.length} shown)
            </button>
          )}
        </div>

        <div className="toolbar-right">
          <select
            className="select-control"
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as SortMode)}
            aria-label="Sort watched anime"
          >
            <option value="az">A → Z</option>
            <option value="recent">Recently Added</option>
            <option value="rating_desc">Top Rated</option>
            <option value="rating_asc">Lowest Rated</option>
          </select>

          <div className="segmented" role="group" aria-label="View mode">
            <button
              type="button"
              className={viewMode === 'grid' ? 'active' : ''}
              onClick={() => setViewMode('grid')}
              aria-label="Grid view"
              title="Grid view"
            >
              <LayoutGrid size={14} />
            </button>
            <button
              type="button"
              className={viewMode === 'table' ? 'active' : ''}
              onClick={() => setViewMode('table')}
              aria-label="Table view"
              title="Table view"
            >
              <List size={14} />
            </button>
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="empty-state">No anime match your current filter.</div>
      ) : viewMode === 'grid' ? (
        <div className="poster-grid minimal-grid">
          {filtered.map((anime) => (
            <PosterCard
              key={anime.id}
              anime={anime}
              metadata={getMetadata(anime.title)}
              onOpen={onOpenAnime}
            />
          ))}
        </div>
      ) : (
        <div className="table-card">
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th style={{ width: 42 }}>#</th>
                  <th>Title</th>
                  <th style={{ width: 96 }}>Rating</th>
                  <th style={{ width: 170 }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((w, idx) => (
                  <tr key={w.id} className="row-clickable" onClick={() => onOpenAnime(w)}>
                    <td className="mono cell-muted">{idx + 1}</td>
                    <td>
                      <div className="table-title-cell">
                        <div
                          className="mini-thumb-sm"
                          style={
                            getMetadata(w.title)?.coverImage
                              ? undefined
                              : { background: getPosterGradient(w.title) }
                          }
                        >
                          {getMetadata(w.title)?.coverImage ? (
                            <img src={getMetadata(w.title)!.coverImage} alt="" loading="lazy" />
                          ) : (
                            getTitleMonogram(w.title)
                          )}
                        </div>
                        <span className="cell-title">{w.title}</span>
                      </div>
                    </td>
                    <td onClick={readOnly ? undefined : (e) => e.stopPropagation()}>
                      {readOnly ? (
                        w.rating ? (
                          <span className="rating-badge">
                            <Star size={10} fill="currentColor" />
                            {w.rating}
                          </span>
                        ) : (
                          <span className="cell-muted">—</span>
                        )
                      ) : (
                        <input
                          type="text"
                          className="inline-rating-input"
                          defaultValue={w.rating ?? ''}
                          key={`${w.id}-${w.rating ?? ''}`}
                          placeholder="—"
                          aria-label={`Personal rating for ${w.title}`}
                          onBlur={(e) => {
                            const next = e.target.value.trim();
                            if (next !== (w.rating ?? '')) {
                              onQuickRatingChange(w.id, next);
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              (e.target as HTMLInputElement).blur();
                            }
                          }}
                        />
                      )}
                    </td>
                    <td>
                      <span className={`status-badge status-${w.status}`}>
                        <span className="status-dot" />
                        {STATUS_META[w.status].shortLabel}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Slide-out Filter Drawer */}
      {filterDrawerOpen && (
        <div
          className="backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Filters"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setFilterDrawerOpen(false);
          }}
        >
          <aside className="drawer drawer-narrow">
            <div className="drawer-header">
              <div>
                <h2 style={{ margin: 0, fontSize: 18 }}>Filters</h2>
                <p className="cell-muted" style={{ margin: '2px 0 0' }}>
                  {filtered.length} of {watched.length} titles shown
                </p>
              </div>
              <button
                type="button"
                className="btn btn-icon btn-ghost"
                onClick={() => setFilterDrawerOpen(false)}
                aria-label="Close filters"
              >
                <X size={18} />
              </button>
            </div>

            <div className="drawer-body">
              <div className="field">
                <label>Status</label>
                <div className="filter-list">
                  <button
                    type="button"
                    className={`filter-list-item ${statusFilter === 'all' ? 'active' : ''}`}
                    onClick={() => setStatusFilter('all')}
                  >
                    <span>All statuses</span>
                    <span className="mono cell-muted">{watched.length}</span>
                  </button>
                  {STATUS_ORDER.map((s) => {
                    const count = watched.filter((w) => w.status === s).length;
                    if (count === 0 && s === 'needs_verification') return null;
                    return (
                      <button
                        key={s}
                        type="button"
                        className={`filter-list-item ${statusFilter === s ? 'active' : ''}`}
                        onClick={() => setStatusFilter(s)}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                          <span
                            className="status-dot"
                            style={{ background: STATUS_META[s].colorVar }}
                          />
                          {STATUS_META[s].shortLabel}
                        </span>
                        <span className="mono cell-muted">{count}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="field" style={{ marginTop: 22 }}>
                <label>Quick toggles</label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <label className="toggle-row">
                    <input
                      type="checkbox"
                      checked={ratedOnly}
                      onChange={(e) => setRatedOnly(e.target.checked)}
                    />
                    <span>Rated titles only</span>
                  </label>
                  <label className="toggle-row">
                    <input
                      type="checkbox"
                      checked={notesOnly}
                      onChange={(e) => setNotesOnly(e.target.checked)}
                    />
                    <span>Has personal notes</span>
                  </label>
                </div>
              </div>
            </div>

            <div className="drawer-footer">
              <button type="button" className="btn btn-ghost" onClick={clearFilters}>
                Reset
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setFilterDrawerOpen(false)}
              >
                Show {filtered.length} Titles
              </button>
            </div>
          </aside>
        </div>
      )}
    </section>
  );
}
