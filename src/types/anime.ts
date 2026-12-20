export type StatusCategory =
  | 'completed'
  | 'continuation_announced'
  | 'released_2026'
  | 'waiting_dormant'
  | 'needs_verification';

export type ResearchGenre =
  | 'romance_comedy_sol'
  | 'action_fantasy_super'
  | 'movies_other';

export interface ContinuationInfo {
  announcedContinuation: string;
  announcementDate: string;
  expectedReleaseDate: string;
  productionStatus: string;
}

export interface WatchedAnime {
  id: string;
  title: string;
  aliases: string[];
  rating: string | null; // Preserved verbatim (e.g., "9/10", "9.60", "8.2")
  notes: string;
  seasonsInfo: string;
  status: StatusCategory;
  statusNote: string;
  continuation?: ContinuationInfo;
  needsTitleVerification?: boolean;
  addedAt: string;
}

export interface ResearchAnime {
  id: string;
  title: string;
  aliases: string[];
  genreSection: ResearchGenre;
  notes: string;
  needsTitleVerification?: boolean;
  addedAt: string;
}

export interface StatusMovement {
  id: string;
  animeId: string;
  title: string;
  from: StatusCategory | 'research' | 'new';
  to: StatusCategory;
  reason: string;
  date: string;
}

export interface ReconciliationEntry {
  id: string;
  date: string;
  type: 'deduplicated' | 'alias_merged' | 'sorted' | 'note';
  summary: string;
}

export interface ExternalMetadata {
  anilistId?: number;
  malId?: number;
  coverImage?: string;
  bannerImage?: string;
  nativeTitle?: string;
  englishTitle?: string;
  romajiTitle?: string;
  format?: string;
  episodes?: number | null;
  status?: string;
  seasonYear?: number | null;
  studios?: string[];
  genres?: string[];
  source?: string;
  description?: string;
  anilistScore?: number | null; // 0-100 scale
  malScore?: number | null; // 0-10 scale
  malMembers?: number | null;
  checkedAt: string;
}

export interface DatabaseState {
  version: number;
  lastUpdated: string;
  lastStatusCheck: string;
  watched: WatchedAnime[];
  research: ResearchAnime[];
  movements: StatusMovement[];
  reconciliationLog: ReconciliationEntry[];
  metadataCache: Record<string, ExternalMetadata>;
}

export type ActiveTab = 'watched' | 'status' | 'research' | 'audit';

export const STATUS_META: Record<
  StatusCategory,
  { label: string; shortLabel: string; description: string; colorVar: string; order: number }
> = {
  completed: {
    label: 'Category 1 – Story / Anime Completed',
    shortLabel: 'Completed',
    description:
      'Main anime adaptation has concluded its intended storyline with no major continuation expected.',
    colorVar: 'var(--status-completed)',
    order: 1,
  },
  continuation_announced: {
    label: 'Category 2 – Official Continuation Announced',
    shortLabel: 'Continuation Announced',
    description:
      'Official new season, sequel movie, cour, or continuation project has been announced.',
    colorVar: 'var(--status-announced)',
    order: 2,
  },
  released_2026: {
    label: 'Category 3 – Released in 2026, No Continuation Announced',
    shortLabel: 'Released 2026',
    description:
      'Incomplete adaptation with new anime content released in 2026 and no further sequel announced yet.',
    colorVar: 'var(--status-2026)',
    order: 3,
  },
  waiting_dormant: {
    label: 'Category 4 – Waiting / Dormant',
    shortLabel: 'Waiting / Dormant',
    description:
      'Incomplete adaptation with no official continuation announced and ≥1 year since last release. Not cancelled.',
    colorVar: 'var(--status-dormant)',
    order: 4,
  },
  needs_verification: {
    label: 'Needs Verification',
    shortLabel: 'Needs Verification',
    description: 'Entry requires clarification or official status check before finalizing placement.',
    colorVar: 'var(--status-verify)',
    order: 5,
  },
};

export const RESEARCH_GENRE_META: Record<
  ResearchGenre,
  { label: string; shortLabel: string; order: number }
> = {
  romance_comedy_sol: {
    label: 'Romance / Comedy / Slice of Life',
    shortLabel: 'Romance & SoL',
    order: 1,
  },
  action_fantasy_super: {
    label: 'Action / Fantasy / Adventure / Supernatural',
    shortLabel: 'Action & Fantasy',
    order: 2,
  },
  movies_other: {
    label: 'Movies / Other Genres',
    shortLabel: 'Movies & Other',
    order: 3,
  },
};
