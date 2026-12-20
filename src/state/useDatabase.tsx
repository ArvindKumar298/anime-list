import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  type ReactNode,
} from 'react';
import { SEED_DATABASE } from '../data/seedDatabase';
import type {
  ContinuationInfo,
  DatabaseState,
  ExternalMetadata,
  ResearchAnime,
  ResearchGenre,
  StatusCategory,
  WatchedAnime,
} from '../types/anime';
import { compareTitlesAZ, createId, normalizeKey } from '../utils/animeRules';

const STORAGE_KEY = 'master_anime_database_v1';

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

type Action =
  | {
      type: 'ADD_WATCHED';
      payload: {
        title: string;
        rating: string | null;
        notes: string;
        seasonsInfo: string;
        status: StatusCategory;
        statusNote: string;
        aliases?: string[];
        continuation?: ContinuationInfo;
      };
    }
  | {
      type: 'UPDATE_WATCHED';
      payload: {
        id: string;
        patch: Partial<Omit<WatchedAnime, 'id' | 'addedAt'>>;
      };
    }
  | {
      type: 'CHANGE_STATUS';
      payload: {
        id: string;
        to: StatusCategory;
        reason: string;
        statusNote?: string;
        continuation?: ContinuationInfo;
      };
    }
  | { type: 'DELETE_WATCHED'; payload: { id: string } }
  | {
      type: 'ADD_RESEARCH';
      payload: {
        title: string;
        genreSection: ResearchGenre;
        notes: string;
        aliases?: string[];
      };
    }
  | {
      type: 'UPDATE_RESEARCH';
      payload: {
        id: string;
        patch: Partial<Omit<ResearchAnime, 'id' | 'addedAt'>>;
      };
    }
  | { type: 'DELETE_RESEARCH'; payload: { id: string } }
  | {
      type: 'MOVE_RESEARCH_TO_WATCHED';
      payload: {
        researchId: string;
        status: StatusCategory;
        statusNote: string;
        rating: string | null;
        seasonsInfo: string;
        notes?: string;
      };
    }
  | { type: 'SORT_ALL_AZ' }
  | { type: 'CACHE_METADATA'; payload: { title: string; metadata: ExternalMetadata } }
  | { type: 'CLEAR_METADATA_CACHE' }
  | { type: 'IMPORT_DATABASE'; payload: DatabaseState }
  | { type: 'APPLY_REMOTE_STATE'; payload: DatabaseState }
  | { type: 'RESET_TO_SEED' };

function sortWatched(list: WatchedAnime[]): WatchedAnime[] {
  return [...list].sort((a, b) => compareTitlesAZ(a.title, b.title));
}

function sortResearch(list: ResearchAnime[]): ResearchAnime[] {
  return [...list].sort((a, b) => compareTitlesAZ(a.title, b.title));
}

function reducer(state: DatabaseState, action: Action): DatabaseState {
  const now = todayIso();

  switch (action.type) {
    case 'ADD_WATCHED': {
      const item: WatchedAnime = {
        id: createId('w', action.payload.title),
        title: action.payload.title.trim(),
        aliases: action.payload.aliases ?? [],
        rating: action.payload.rating?.trim() ? action.payload.rating.trim() : null,
        notes: action.payload.notes.trim(),
        seasonsInfo: action.payload.seasonsInfo.trim() || 'Watched (details not yet recorded)',
        status: action.payload.status,
        statusNote: action.payload.statusNote.trim(),
        continuation: action.payload.continuation,
        addedAt: now,
      };
      return {
        ...state,
        lastUpdated: now,
        watched: sortWatched([...state.watched, item]),
        movements: [
          {
            id: createId('m', item.title),
            animeId: item.id,
            title: item.title,
            from: 'new',
            to: item.status,
            reason: item.statusNote || 'Added to Watched List.',
            date: now,
          },
          ...state.movements,
        ],
      };
    }

    case 'UPDATE_WATCHED': {
      const watched = state.watched.map((w) => {
        if (w.id !== action.payload.id) return w;
        const nextTitle =
          action.payload.patch.title !== undefined ? action.payload.patch.title.trim() : w.title;
        const nextRating =
          action.payload.patch.rating !== undefined
            ? action.payload.patch.rating && action.payload.patch.rating.trim()
              ? action.payload.patch.rating.trim()
              : null
            : w.rating;
        return {
          ...w,
          ...action.payload.patch,
          title: nextTitle,
          rating: nextRating,
        };
      });
      return {
        ...state,
        lastUpdated: now,
        watched: sortWatched(watched),
      };
    }

    case 'CHANGE_STATUS': {
      const target = state.watched.find((w) => w.id === action.payload.id);
      if (!target) return state;
      const from = target.status;
      const to = action.payload.to;
      const reason = action.payload.reason.trim() || 'Manual status classification update.';
      const watched = state.watched.map((w) =>
        w.id === target.id
          ? {
              ...w,
              status: to,
              statusNote: action.payload.statusNote ?? reason,
              continuation:
                to === 'continuation_announced' ? action.payload.continuation ?? w.continuation : undefined,
            }
          : w
      );
      return {
        ...state,
        lastUpdated: now,
        lastStatusCheck: now,
        watched,
        movements:
          from !== to
            ? [
                {
                  id: createId('m', target.title),
                  animeId: target.id,
                  title: target.title,
                  from,
                  to,
                  reason,
                  date: now,
                },
                ...state.movements,
              ]
            : state.movements,
      };
    }

    case 'DELETE_WATCHED': {
      return {
        ...state,
        lastUpdated: now,
        watched: state.watched.filter((w) => w.id !== action.payload.id),
      };
    }

    case 'ADD_RESEARCH': {
      const item: ResearchAnime = {
        id: createId('r', action.payload.title),
        title: action.payload.title.trim(),
        aliases: action.payload.aliases ?? [],
        genreSection: action.payload.genreSection,
        notes: action.payload.notes.trim(),
        addedAt: now,
      };
      return {
        ...state,
        lastUpdated: now,
        research: sortResearch([...state.research, item]),
      };
    }

    case 'UPDATE_RESEARCH': {
      const research = state.research.map((r) =>
        r.id === action.payload.id
          ? {
              ...r,
              ...action.payload.patch,
              title:
                action.payload.patch.title !== undefined
                  ? action.payload.patch.title.trim()
                  : r.title,
            }
          : r
      );
      return {
        ...state,
        lastUpdated: now,
        research: sortResearch(research),
      };
    }

    case 'DELETE_RESEARCH': {
      return {
        ...state,
        lastUpdated: now,
        research: state.research.filter((r) => r.id !== action.payload.id),
      };
    }

    case 'MOVE_RESEARCH_TO_WATCHED': {
      const source = state.research.find((r) => r.id === action.payload.researchId);
      if (!source) return state;

      const newWatched: WatchedAnime = {
        id: createId('w', source.title),
        title: source.title,
        aliases: source.aliases,
        rating: action.payload.rating?.trim() ? action.payload.rating.trim() : null,
        notes:
          action.payload.notes !== undefined ? action.payload.notes.trim() : source.notes.trim(),
        seasonsInfo: action.payload.seasonsInfo.trim() || 'Watched (moved from Research List)',
        status: action.payload.status,
        statusNote: action.payload.statusNote.trim(),
        addedAt: now,
      };

      return {
        ...state,
        lastUpdated: now,
        watched: sortWatched([...state.watched, newWatched]),
        research: state.research.filter((r) => r.id !== source.id),
        movements: [
          {
            id: createId('m', source.title),
            animeId: newWatched.id,
            title: newWatched.title,
            from: 'research',
            to: newWatched.status,
            reason: `Confirmed watched and moved from Research List. ${newWatched.statusNote}`.trim(),
            date: now,
          },
          ...state.movements,
        ],
      };
    }

    case 'SORT_ALL_AZ':
      return {
        ...state,
        watched: sortWatched(state.watched),
        research: sortResearch(state.research),
      };

    case 'CACHE_METADATA': {
      const key = normalizeKey(action.payload.title);
      return {
        ...state,
        metadataCache: {
          ...state.metadataCache,
          [key]: action.payload.metadata,
        },
      };
    }

    case 'CLEAR_METADATA_CACHE':
      return { ...state, metadataCache: {} };

    case 'IMPORT_DATABASE':
    case 'APPLY_REMOTE_STATE':
      return {
        ...action.payload,
        watched: sortWatched(action.payload.watched),
        research: sortResearch(action.payload.research),
      };

    case 'RESET_TO_SEED':
      return {
        ...SEED_DATABASE,
        metadataCache: { ...SEED_DATABASE.metadataCache, ...state.metadataCache },
      };

    default:
      return state;
  }
}

function loadInitialState(): DatabaseState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return SEED_DATABASE;
    const parsed = JSON.parse(raw) as Partial<DatabaseState>;
    if (!Array.isArray(parsed.watched) || !Array.isArray(parsed.research)) {
      return SEED_DATABASE;
    }
    return {
      version: parsed.version ?? 1,
      lastUpdated: parsed.lastUpdated ?? SEED_DATABASE.lastUpdated,
      lastStatusCheck: parsed.lastStatusCheck ?? SEED_DATABASE.lastStatusCheck,
      watched: parsed.watched,
      research: parsed.research,
      movements: Array.isArray(parsed.movements) ? parsed.movements : SEED_DATABASE.movements,
      reconciliationLog: Array.isArray(parsed.reconciliationLog)
        ? parsed.reconciliationLog
        : SEED_DATABASE.reconciliationLog,
      metadataCache: {
        ...SEED_DATABASE.metadataCache,
        ...(parsed.metadataCache && typeof parsed.metadataCache === 'object'
          ? parsed.metadataCache
          : {}),
      },
    };
  } catch {
    return SEED_DATABASE;
  }
}

interface DatabaseContextValue {
  state: DatabaseState;
  dispatch: React.Dispatch<Action>;
  getMetadata: (title: string) => ExternalMetadata | undefined;
  mutationVersion: number;
}

const DatabaseContext = createContext<DatabaseContextValue | null>(null);

const NON_SYNC_ACTIONS = new Set<Action['type']>(['CACHE_METADATA', 'APPLY_REMOTE_STATE']);

export function DatabaseProvider({ children }: { children: ReactNode }) {
  const [state, rawDispatch] = useReducer(reducer, undefined, loadInitialState);
  const [mutationVersion, incrementMutation] = useReducer((v: number) => v + 1, 0);

  const dispatch: React.Dispatch<Action> = useMemo(
    () => (action: Action) => {
      rawDispatch(action);
      if (!NON_SYNC_ACTIONS.has(action.type)) {
        incrementMutation();
      }
    },
    []
  );

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors gracefully
    }
  }, [state]);

  const value = useMemo<DatabaseContextValue>(
    () => ({
      state,
      dispatch,
      getMetadata: (title: string) => state.metadataCache[normalizeKey(title)],
      mutationVersion,
    }),
    [state, dispatch, mutationVersion]
  );

  return <DatabaseContext.Provider value={value}>{children}</DatabaseContext.Provider>;
}

export function useDatabase(): DatabaseContextValue {
  const ctx = useContext(DatabaseContext);
  if (!ctx) {
    throw new Error('useDatabase must be used inside <DatabaseProvider>');
  }
  return ctx;
}
