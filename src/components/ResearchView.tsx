import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { useMemo } from 'react';
import {
  RESEARCH_GENRE_META,
  type ExternalMetadata,
  type ResearchAnime,
  type ResearchGenre,
} from '../types/anime';
import {
  compareTitlesAZ,
  getPosterGradient,
  getTitleMonogram,
  normalizeKey,
} from '../utils/animeRules';

interface ResearchViewProps {
  research: ResearchAnime[];
  search: string;
  getMetadata: (title: string) => ExternalMetadata | undefined;
  onOpenResearch: (item: ResearchAnime) => void;
  onMarkWatched: (item: ResearchAnime) => void;
  readOnly: boolean;
}

const GENRE_ORDER: ResearchGenre[] = [
  'romance_comedy_sol',
  'action_fantasy_super',
  'movies_other',
];

export function ResearchView({
  research,
  search,
  getMetadata,
  onOpenResearch,
  onMarkWatched,
  readOnly,
}: ResearchViewProps) {
  const grouped = useMemo(() => {
    const q = normalizeKey(search);
    const map: Record<ResearchGenre, ResearchAnime[]> = {
      romance_comedy_sol: [],
      action_fantasy_super: [],
      movies_other: [],
    };
    for (const r of research) {
      if (
        q &&
        !normalizeKey(r.title).includes(q) &&
        !r.aliases.some((a) => normalizeKey(a).includes(q)) &&
        !normalizeKey(r.notes).includes(q)
      ) {
        continue;
      }
      map[r.genreSection].push(r);
    }
    for (const g of GENRE_ORDER) {
      map[g].sort((a, b) => compareTitlesAZ(a.title, b.title));
    }
    return map;
  }, [research, search]);

  return (
    <section>
      {GENRE_ORDER.map((genre) => {
        const items = grouped[genre];
        const meta = RESEARCH_GENRE_META[genre];
        return (
          <div key={genre} className="category-section">
            <div className="category-head">
              <div className="category-title-wrap">
                <span
                  className="category-bar"
                  style={{ background: 'linear-gradient(180deg, var(--accent), var(--accent-cyan))' }}
                  aria-hidden="true"
                />
                <h3>{meta.label}</h3>
                <span className="tab-count-minimal">{items.length}</span>
              </div>
            </div>

            {items.length === 0 ? (
              <div className="empty-state" style={{ padding: 24 }}>
                No titles match your search.
              </div>
            ) : (
              <div className="compact-status-grid">
                {items.map((item) => {
                  const ext = getMetadata(item.title);
                  return (
                    <div key={item.id} className="compact-row-card" style={{ cursor: 'pointer' }} onClick={() => onOpenResearch(item)}>
                      <div
                        className="mini-thumb-sm"
                        style={
                          ext?.coverImage ? undefined : { background: getPosterGradient(item.title) }
                        }
                      >
                        {ext?.coverImage ? (
                          <img src={ext.coverImage} alt="" loading="lazy" />
                        ) : (
                          getTitleMonogram(item.title)
                        )}
                      </div>
                      <span className="compact-row-title">
                        {item.title}
                        {item.needsTitleVerification && (
                          <AlertTriangle
                            size={12}
                            color="var(--status-verify)"
                            style={{ marginLeft: 6, verticalAlign: 'middle' }}
                            aria-label="Verify exact title"
                          />
                        )}
                      </span>
                      {!readOnly && (
                        <button
                          type="button"
                          className="btn btn-icon btn-sm btn-ghost"
                          title="Mark watched"
                          aria-label={`Mark ${item.title} as watched`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onMarkWatched(item);
                          }}
                        >
                          <CheckCircle2 size={16} color="var(--accent)" />
                        </button>
                      )}
                    </div>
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
