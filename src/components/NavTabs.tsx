import type { ActiveTab } from '../types/anime';

interface NavTabsProps {
  active: ActiveTab;
  onChange: (tab: ActiveTab) => void;
  watchedCount: number;
  researchCount: number;
  flagCount: number;
}

export function NavTabs({ active, onChange, watchedCount, researchCount }: NavTabsProps) {
  return (
    <nav className="tabs-bar" aria-label="Database lists">
      <div className="tabs-inner">
        <button
          type="button"
          className={`tab-btn ${active === 'watched' ? 'active' : ''}`}
          onClick={() => onChange('watched')}
        >
          <span>Watched</span>
          <span className="tab-count-minimal">{watchedCount}</span>
        </button>

        <button
          type="button"
          className={`tab-btn ${active === 'status' ? 'active' : ''}`}
          onClick={() => onChange('status')}
        >
          <span>Status</span>
        </button>

        <button
          type="button"
          className={`tab-btn ${active === 'research' ? 'active' : ''}`}
          onClick={() => onChange('research')}
        >
          <span>Research</span>
          <span className="tab-count-minimal">{researchCount}</span>
        </button>

        <button
          type="button"
          className={`tab-btn ${active === 'audit' ? 'active' : ''}`}
          onClick={() => onChange('audit')}
        >
          <span>Audit</span>
        </button>
      </div>
    </nav>
  );
}
