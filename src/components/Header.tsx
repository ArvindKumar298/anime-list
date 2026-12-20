import {
  Cloud,
  FileJson,
  FileText,
  ImageDown,
  Moon,
  MoreHorizontal,
  Plus,
  Search,
  Sun,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { SyncStatus } from '../services/githubSync';

interface HeaderProps {
  watchedCount: number;
  researchCount: number;
  lastStatusCheck: string;
  search: string;
  onSearchChange: (val: string) => void;
  searchRef: React.RefObject<HTMLInputElement | null>;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onOpenAdd: () => void;
  onExportMarkdown: () => void;
  onExportJson: () => void;
  onFetchMissingArt: () => void;
  isFetchingArt: boolean;
  missingArtCount: number;
  syncStatus: SyncStatus;
  onOpenSync: () => void;
  readOnly: boolean;
}

export function Header({
  watchedCount,
  researchCount,
  lastStatusCheck,
  search,
  onSearchChange,
  searchRef,
  theme,
  onToggleTheme,
  onOpenAdd,
  onExportMarkdown,
  onExportJson,
  onFetchMissingArt,
  isFetchingArt,
  missingArtCount,
  syncStatus,
  onOpenSync,
  readOnly,
}: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  return (
    <header className="app-header">
      <div className="header-inner">
        <div className="brand">
          <div className="brand-mark" aria-hidden="true">
            A
          </div>
          <div className="brand-text">
            <h1>Anime List</h1>
          </div>
        </div>

        <div className="search-wrap">
          <Search size={15} aria-hidden="true" />
          <input
            ref={searchRef}
            type="search"
            className="search-input"
            placeholder="Search anime…"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            aria-label="Search anime across lists"
          />
          {search ? (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="search-clear-btn"
            >
              <X size={14} />
            </button>
          ) : (
            <span className="search-kbd" aria-hidden="true">
              /
            </span>
          )}
        </div>

        <div className="header-actions">
          {!readOnly && (
            <button type="button" className="btn btn-primary" onClick={onOpenAdd}>
              <Plus size={15} />
              <span>Add</span>
            </button>
          )}

          <button
            type="button"
            className="btn btn-icon"
            onClick={onToggleTheme}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
          >
            {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          </button>

          <div className="dropdown-wrap" ref={dropdownRef}>
            <button
              type="button"
              className="btn btn-icon more-menu-btn"
              onClick={() => setMenuOpen((o) => !o)}
              aria-expanded={menuOpen}
              aria-label="More actions"
              title="Sync, export & tools"
            >
              <MoreHorizontal size={16} />
              {(syncStatus === 'unsynced' || syncStatus === 'error' || syncStatus === 'conflict') && (
                <span
                  className={`sync-corner-dot ${syncStatus === 'unsynced' ? 'warn' : 'err'}`}
                  aria-hidden="true"
                />
              )}
              {syncStatus === 'idle' && (
                <span className="sync-corner-dot ok" aria-hidden="true" />
              )}
            </button>
            {menuOpen && (
              <div className="dropdown-menu" role="menu">
                <div className="dropdown-meta">
                  {watchedCount} Watched · {researchCount} Research
                  <br />
                  Checked {lastStatusCheck}
                </div>
                <button
                  type="button"
                  className="dropdown-item"
                  role="menuitem"
                  onClick={() => {
                    onOpenSync();
                    setMenuOpen(false);
                  }}
                >
                  <Cloud size={15} />
                  <span>
                    {readOnly
                      ? 'Owner Login (GitHub Sync)'
                      : `GitHub Sync${
                          syncStatus === 'idle'
                            ? ' (Synced)'
                            : syncStatus === 'unsynced'
                              ? ' (Unsynced)'
                              : syncStatus === 'conflict'
                                ? ' (Conflict)'
                                : ''
                        }`}
                  </span>
                </button>
                <button
                  type="button"
                  className="dropdown-item"
                  role="menuitem"
                  onClick={() => {
                    onExportMarkdown();
                    setMenuOpen(false);
                  }}
                >
                  <FileText size={15} />
                  <span>Export Markdown</span>
                </button>
                <button
                  type="button"
                  className="dropdown-item"
                  role="menuitem"
                  onClick={() => {
                    onExportJson();
                    setMenuOpen(false);
                  }}
                >
                  <FileJson size={15} />
                  <span>Export JSON Backup</span>
                </button>
                {!readOnly && missingArtCount > 0 && (
                  <button
                    type="button"
                    className="dropdown-item"
                    role="menuitem"
                    disabled={isFetchingArt}
                    onClick={() => {
                      onFetchMissingArt();
                      setMenuOpen(false);
                    }}
                  >
                    <ImageDown size={15} />
                    <span>{isFetchingArt ? 'Fetching art…' : `Fetch Missing Art (${missingArtCount})`}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
