import { Star } from 'lucide-react';
import { useMemo, useState } from 'react';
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
} from '../utils/animeRules';

interface StatusBoardViewProps {
  watched: WatchedAnime[];
  lastStatusCheck: string;
  search: string;
  getMetadata: (title: string) => ExternalMetadata | undefined;
  onOpenAnime: (anime: WatchedAnime) => void;
}

const CATEGORIES: StatusCategory[] = [
  'completed',
  'continuation_announced',
  'released_2026',
  'waiting_dormant',
  'needs_verification',
];

export function StatusBoardView({
  watched,
  lastStatusCheck,
  search,
  getMetadata,
  onOpenAnime,
}: StatusBoardViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<StatusCategory | 'all'>('all');

  const grouped = useMemo(() => {
    const q = normalizeKey(search);
    const map: Record<StatusCategory, WatchedAnime[]> = {
      completed: [],
      continuation_announced: [],
      released_2026: [],
      waiting_dormant: [],
      needs_verification: [],
    };
    for (const w of watched) {
      if (
        q &&
        !normalizeKey(w.title).includes(q) &&
        !w.aliases.some((a) => normalizeKey(a).includes(q)) &&
        !normalizeKey(w.statusNote).includes(q)
      ) {
        continue;
      }
      map[w.status].push(w);
    }
    for (const key of CATEGORIES) {
      map[key].sort((a, b) => compareTitlesAZ(a.title, b.title));
    }
    return map;
  }, [watched, search]);

  const totalCounts = useMemo(() => {
    const counts: Record<StatusCategory, number> = {
      completed: 0,
      continuation_announced: 0,
      released_2026: 0,
      waiting_dormant: 0,
      needs_verification: 0,
    };
    watched.forEach((w) => {
      counts[w.status] += 1;
    });
    return counts;
  }, [watched]);

  const visibleCategories =
    selectedCategory === 'all' ? CATEGORIES : [selectedCategory];

  return (
    <section>
      <div className="stats-grid compact-stats">
        {CATEGORIES.map((cat) => {
          const isSelected = selectedCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              className="stat-card"
              onClick={() => setSelectedCategory(isSelected ? 'all' : cat)}
              style={{
                borderColor: isSelected ? STATUS_META[cat].colorVar : undefined,
              }}
            >
              <span className="stat-label">
                <span
                  className="status-dot"
                  style={{ background: STATUS_META[cat].colorVar }}
                />
                {STATUS_META[cat].shortLabel}
              </span>
              <span className="stat-value" style={{ color: STATUS_META[cat].colorVar }}>
                {totalCounts[cat]}
              </span>
            </button>
          );
        })}
      </div>

      {visibleCategories.map((cat) => {
        const items = grouped[cat];
        if (items.length === 0 && cat === 'needs_verification' && selectedCategory === 'all') {
          return null;
        }
        const meta = STATUS_META[cat];

        return (
          <div key={cat} className="category-section">
            <div className="category-head">
              <div className="category-title-wrap">
                <span
                  className="category-bar"
                  style={{ background: meta.colorVar }}
                  aria-hidden="true"
                />
                <h3>{meta.shortLabel}</h3>
                <span className="tab-count-minimal">{items.length}</span>
              </div>
              {cat === 'continuation_announced' && (
                <span className="cell-muted mono" style={{ fontSize: 11.5 }}>
                  Checked {lastStatusCheck}
                </span>
              )}
            </div>

            {items.length === 0 ? (
              <div className="empty-state" style={{ padding: 24 }}>
                No titles match your filter.
              </div>
            ) : cat === 'continuation_announced' ? (
              <div className="table-card">
                <div className="table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Title</th>
                        <th>Continuation</th>
                        <th>Release</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((w) => {
                        const ext = getMetadata(w.title);
                        return (
                          <tr
                            key={w.id}
                            className="row-clickable"
                            onClick={() => onOpenAnime(w)}
                          >
                            <td>
                              <div className="table-title-cell">
                                <div
                                  className="mini-thumb-sm"
                                  style={
                                    ext?.coverImage
                                      ? undefined
                                      : { background: getPosterGradient(w.title) }
                                  }
                                >
                                  {ext?.coverImage ? (
                                    <img src={ext.coverImage} alt="" loading="lazy" />
                                  ) : (
                                    getTitleMonogram(w.title)
                                  )}
                                </div>
                                <span className="cell-title">{w.title}</span>
                              </div>
                            </td>
                            <td className="cell-muted">
                              {w.continuation?.announcedContinuation || 'TBA'}
                            </td>
                            <td className="mono" style={{ fontSize: 12.5, whiteSpace: 'nowrap' }}>
                              {w.continuation?.expectedReleaseDate || 'TBA'}
                            </td>
                            <td>
                              <span className="chip">
                                {w.continuation?.productionStatus || 'Announced'}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="compact-status-grid">
                {items.map((w) => {
                  const ext = getMetadata(w.title);
                  return (
                    <button
                      key={w.id}
                      type="button"
                      className="compact-row-card"
                      onClick={() => onOpenAnime(w)}
                    >
                      <div
                        className="mini-thumb-sm"
                        style={
                          ext?.coverImage ? undefined : { background: getPosterGradient(w.title) }
                        }
                      >
                        {ext?.coverImage ? (
                          <img src={ext.coverImage} alt="" loading="lazy" />
                        ) : (
                          getTitleMonogram(w.title)
                        )}
                      </div>
                      <span className="compact-row-title">{w.title}</span>
                      {w.rating && (
                        <span className="rating-badge" style={{ flexShrink: 0 }}>
                          <Star size={10} fill="currentColor" />
                          {w.rating}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}
